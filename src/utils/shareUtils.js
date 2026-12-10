/**
 * shareUtils.js — Pure utility functions for UPI and payment-request sharing.
 * No React, no localStorage, no side effects.
 */

// UPI handle: letters / digits / dot / dash / underscore before the @,
// one or more letters after it.
const UPI_RE = /^[\w.\-]+@[a-zA-Z]+$/; // eslint-disable-line no-useless-escape

export function isValidUpiId(id) {
  if (!id || typeof id !== 'string') return false;
  return UPI_RE.test(id.trim());
}

export function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  // Simple, sensible check: local@domain.tld
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Normalise a phone string to E.164 digits (no + prefix).
 * Returns null for unrecognised / too-short numbers.
 *
 * Rules (after stripping non-digits):
 *   10 digits, first digit 6-9  →  "91" + digits
 *   12 digits, starts with "91" →  unchanged
 *   11 digits, starts with "0"  →  strip leading 0 → check 10-digit rule
 *   leading +91 handled by stripping non-digits first
 *   anything else               →  null
 */
export function normalizePhone(phone) {
  if (!phone && phone !== 0) return null;
  // Strip everything that is not a digit (handles +, spaces, dashes, parens)
  const digits = String(phone).replace(/\D/g, '');

  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return '91' + digits;
  }

  if (digits.length === 12 && digits.startsWith('91')) {
    // Validate the local 10-digit part
    const local = digits.slice(2);
    if (/^[6-9]/.test(local)) return digits;
    return null;
  }

  if (digits.length === 11 && digits.startsWith('0')) {
    const local = digits.slice(1);
    if (/^[6-9]/.test(local)) return '91' + local;
    return null;
  }

  return null;
}

/** ₹X.XX — matches the style used on the Payments page. */
export function formatMoney(amount) {
  const num = Number(amount);
  if (isNaN(num)) return '₹0.00';
  return `₹${num.toFixed(2)}`;
}

/**
 * Build a upi://pay deep link.
 * Returns null when upiId is invalid or amount ≤ 0.
 */
export function buildUpiLink({ upiId, name, amount, note } = {}) {
  if (!isValidUpiId(upiId)) return null;
  const num = Number(amount);
  if (!num || num <= 0 || isNaN(num)) return null;

  const pn = (name && name.trim()) ? name.trim() : 'Business';
  const tn = note ? String(note).trim().slice(0, 50) : '';

  const params = [
    `pa=${encodeURIComponent(upiId.trim())}`,
    `pn=${encodeURIComponent(pn)}`,
    `am=${num.toFixed(2)}`,
    `cu=INR`,
  ];
  if (tn) params.push(`tn=${encodeURIComponent(tn)}`);

  return `upi://pay?${params.join('&')}`;
}

/**
 * Build a public web pay-page URL that works cleanly across WhatsApp, email, and SMS.
 * Returns null if the UPI ID or amount is invalid or no origin is available.
 */
export function buildPayPageUrl({ upiId, name, amount, note, origin } = {}) {
  if (!isValidUpiId(upiId)) return null;

  const num = Number(amount);
  if (
    amount === '' ||
    amount === null ||
    amount === undefined ||
    !Number.isFinite(num) ||
    num <= 0
  ) {
    return null;
  }

  const rounded = Math.round(num * 100) / 100;
  if (rounded <= 0) return null;

  const configuredOrigin =
    (typeof globalThis !== 'undefined' &&
      (globalThis.__BILLVAULT_PUBLIC_URL__ ||
        globalThis.process?.env?.VITE_PUBLIC_URL)) ||
    import.meta.env?.VITE_PUBLIC_URL ||
    '';

  let baseOrigin = '';
  if (origin !== undefined) {
    baseOrigin = origin === null ? '' : String(origin).trim();
  } else if (configuredOrigin && String(configuredOrigin).trim()) {
    baseOrigin = String(configuredOrigin).trim();
  } else if (
    typeof window !== 'undefined' &&
    window.location &&
    window.location.origin &&
    window.location.origin !== 'null'
  ) {
    baseOrigin = window.location.origin;
  }
  baseOrigin = baseOrigin.replace(/\/+$/, '');
  if (!baseOrigin) return null;

  const pa = upiId.trim();
  const pn = name ? String(name).trim().slice(0, 60) : '';
  const tn = note ? String(note).trim().slice(0, 50) : '';

  const params = [`pa=${encodeURIComponent(pa)}`];
  if (pn) params.push(`pn=${encodeURIComponent(pn)}`);
  params.push(`am=${rounded.toFixed(2)}`);
  if (tn) params.push(`tn=${encodeURIComponent(tn)}`);

  return `${baseOrigin}/pay?${params.join('&')}`;
}

/**
 * Build a short, polite plain-text payment request message.
 */
export function buildPaymentMessage({
  customerName,
  invoiceId,
  amountDue,
  dueDate,
  businessName,
  upiId,
  payPageUrl,
  payUrl,
  origin,
} = {}) {
  const lines = [];

  const greeting = customerName ? `Dear ${customerName},` : 'Dear Customer,';
  lines.push(greeting);
  lines.push('');

  const biz = businessName ? businessName : 'We';
  lines.push(
    `${biz === 'We' ? 'We' : businessName} would like to remind you of the following payment:`
  );
  lines.push('');

  if (invoiceId) lines.push(`Invoice: ${invoiceId}`);
  if (amountDue !== undefined && amountDue !== null) {
    lines.push(`Amount Due: ${formatMoney(amountDue)}`);
  }
  if (dueDate) lines.push(`Due Date: ${dueDate}`);

  const validUpi = upiId && isValidUpiId(upiId) ? upiId.trim() : '';
  if (validUpi) {
    lines.push('');
    lines.push(`UPI ID: ${validUpi}`);
  }

  lines.push('');
  lines.push('Please make the payment at your earliest convenience.');
  lines.push('');
  if (businessName) lines.push(`Thank you,\n${businessName}`);
  else lines.push('Thank you.');

  const providedUrl = payPageUrl !== undefined ? payPageUrl : payUrl;
  let resolvedPayUrl = null;
  if (providedUrl !== undefined) {
    resolvedPayUrl =
      typeof providedUrl === 'string' && /^https?:\/\//i.test(providedUrl.trim())
        ? providedUrl.trim()
        : null;
  } else if (validUpi) {
    resolvedPayUrl = buildPayPageUrl({
      upiId: validUpi,
      name: businessName,
      amount: amountDue,
      note: invoiceId ? `Invoice ${invoiceId}` : '',
      origin,
    });
  }

  if (resolvedPayUrl) {
    lines.push('');
    lines.push(`Pay here: ${resolvedPayUrl}`);
  }

  return lines.join('\n');
}

/**
 * Build a WhatsApp wa.me URL.
 * If phone normalises successfully, embeds the number; otherwise uses the
 * numberless https://wa.me/?text=... form so the user can pick a contact.
 */
export function buildWhatsAppUrl(phone, text) {
  const encoded = encodeURIComponent(text || '');
  const number = normalizePhone(phone);
  if (number) {
    return `https://wa.me/${number}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

/**
 * Build a mailto: URL.
 * If email is valid, it becomes the recipient; otherwise the recipient is
 * omitted so the user's mail client opens an empty To: field.
 */
export function buildMailtoUrl(email, subject, body) {
  const params = [];
  if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
  if (body) params.push(`body=${encodeURIComponent(body)}`);
  const qs = params.length ? `?${params.join('&')}` : '';

  if (isValidEmail(email)) {
    return `mailto:${email.trim()}${qs}`;
  }
  return `mailto:${qs}`;
}

/**
 * Build a Gmail web compose URL.
 * Includes `to` only when email is valid so browser users without a default
 * mail app can still compose a message in Gmail.
 */
export function buildGmailComposeUrl(email, subject, body) {
  const params = ['view=cm', 'fs=1'];
  if (isValidEmail(email)) {
    params.push(`to=${encodeURIComponent(email.trim())}`);
  }
  if (subject) {
    params.push(`su=${encodeURIComponent(subject)}`);
  }
  if (body) {
    params.push(`body=${encodeURIComponent(body)}`);
  }
  return `https://mail.google.com/mail/?${params.join('&')}`;
}
