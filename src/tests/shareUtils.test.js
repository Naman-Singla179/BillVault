import {
  isValidUpiId,
  isValidEmail,
  normalizePhone,
  formatMoney,
  buildUpiLink,
  buildPayPageUrl,
  buildPaymentMessage,
  buildWhatsAppUrl,
  buildMailtoUrl,
  buildGmailComposeUrl,
} from '../utils/shareUtils';

// ── isValidUpiId ─────────────────────────────────────────────────────────────
describe('isValidUpiId', () => {
  test.each([
    ['name@bank',      true],
    ['a.b-c_d@upi',   true],
    ['user123@axl',   true],
    ['x@y',           true],
    ['@bank',         false],
    ['name@',         false],
    ['no-at',         false],
    ['',              false],
    [null,            false],
    [undefined,       false],
    ['spaces @bank',  false],
    ['name@@bank',    false],
  ])('isValidUpiId(%s) → %s', (input, expected) => {
    expect(isValidUpiId(input)).toBe(expected);
  });
});

// ── isValidEmail ─────────────────────────────────────────────────────────────
describe('isValidEmail', () => {
  test.each([
    ['user@example.com',    true],
    ['a+b@c.io',            true],
    ['user@sub.domain.org', true],
    ['',                    false],
    ['noatsign',            false],
    ['@nodomain.com',       false],
    ['user@',               false],
    ['user@domain',         false],
    [null,                  false],
    [undefined,             false],
  ])('isValidEmail(%s) → %s', (input, expected) => {
    expect(isValidEmail(input)).toBe(expected);
  });
});

// ── normalizePhone ────────────────────────────────────────────────────────────
describe('normalizePhone', () => {
  test('10-digit starting 6 → prefixed with 91', () => {
    expect(normalizePhone('9876543210')).toBe('919876543210');
  });

  test('10-digit starting 7 → prefixed with 91', () => {
    expect(normalizePhone('7001234567')).toBe('917001234567');
  });

  test('+91 prefix stripped and returned as 91+10', () => {
    expect(normalizePhone('+919876543210')).toBe('919876543210');
  });

  test('12 digits starting 91 with valid local → unchanged', () => {
    expect(normalizePhone('919876543210')).toBe('919876543210');
  });

  test('11 digits starting with 0 → strip 0, prefix 91', () => {
    expect(normalizePhone('09876543210')).toBe('919876543210');
  });

  test('10-digit starting 5 (not 6-9) → null', () => {
    expect(normalizePhone('5123456789')).toBe(null);
  });

  test('9 digits → null', () => {
    expect(normalizePhone('987654321')).toBe(null);
  });

  test('junk string → null', () => {
    expect(normalizePhone('abc')).toBe(null);
  });

  test('null → null', () => {
    expect(normalizePhone(null)).toBe(null);
  });

  test('empty string → null', () => {
    expect(normalizePhone('')).toBe(null);
  });
});

// ── formatMoney ───────────────────────────────────────────────────────────────
describe('formatMoney', () => {
  test('integer → two decimals with ₹', () => {
    expect(formatMoney(1500)).toBe('₹1500.00');
  });

  test('float rounded to 2dp', () => {
    expect(formatMoney(99.9)).toBe('₹99.90');
  });

  test('zero', () => {
    expect(formatMoney(0)).toBe('₹0.00');
  });

  test('NaN → ₹0.00', () => {
    expect(formatMoney('abc')).toBe('₹0.00');
  });
});

// ── buildUpiLink ──────────────────────────────────────────────────────────────
describe('buildUpiLink', () => {
  test('valid inputs produce correct UPI URL', () => {
    const url = buildUpiLink({ upiId: 'test@upi', name: 'Acme', amount: 500, note: 'Invoice 1' });
    expect(url).toMatch(/^upi:\/\/pay\?/);
    expect(url).toContain('pa=test%40upi');
    expect(url).toContain('pn=Acme');
    expect(url).toContain('am=500.00');
    expect(url).toContain('cu=INR');
    expect(url).toContain('tn=Invoice%201');
  });

  test('note trimmed to 50 characters', () => {
    const longNote = 'A'.repeat(60);
    const url = buildUpiLink({ upiId: 'x@y', name: 'B', amount: 1, note: longNote });
    // Decoded tn param should be 50 chars
    const tnMatch = url.match(/tn=([^&]+)/);
    expect(tnMatch).not.toBeNull();
    expect(decodeURIComponent(tnMatch[1]).length).toBe(50);
  });

  test('empty name falls back to "Business"', () => {
    const url = buildUpiLink({ upiId: 'x@y', name: '', amount: 100 });
    expect(url).toContain('pn=Business');
  });

  test('invalid upiId → null', () => {
    expect(buildUpiLink({ upiId: 'invalid', name: 'X', amount: 100 })).toBeNull();
  });

  test('amount = 0 → null', () => {
    expect(buildUpiLink({ upiId: 'x@y', name: 'X', amount: 0 })).toBeNull();
  });

  test('negative amount → null', () => {
    expect(buildUpiLink({ upiId: 'x@y', name: 'X', amount: -5 })).toBeNull();
  });

  test('no upiId → null', () => {
    expect(buildUpiLink({ amount: 100 })).toBeNull();
  });
});

// ── buildWhatsAppUrl ──────────────────────────────────────────────────────────
describe('buildWhatsAppUrl', () => {
  test('valid phone embeds number in URL', () => {
    const url = buildWhatsAppUrl('9876543210', 'Hello');
    expect(url).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
  });

  test('invalid phone uses numberless form', () => {
    const url = buildWhatsAppUrl('123', 'Hello');
    expect(url).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });

  test('null phone uses numberless form', () => {
    const url = buildWhatsAppUrl(null, 'Hello');
    expect(url).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });

  test('text is encoded', () => {
    const url = buildWhatsAppUrl(null, 'Hi & bye');
    expect(url).toContain(encodeURIComponent('Hi & bye'));
  });
});

// ── buildMailtoUrl ────────────────────────────────────────────────────────────
describe('buildMailtoUrl', () => {
  test('valid email is included as recipient', () => {
    const url = buildMailtoUrl('a@b.com', 'Subject', 'Body');
    expect(url).toMatch(/^mailto:a@b\.com\?/);
    expect(url).toContain('subject=Subject');
    expect(url).toContain('body=Body');
  });

  test('invalid email omits recipient', () => {
    const url = buildMailtoUrl('notvalid', 'Subject', 'Body');
    expect(url).toMatch(/^mailto:\?/);
  });

  test('null email omits recipient', () => {
    const url = buildMailtoUrl(null, 'Sub', 'Bod');
    expect(url).toMatch(/^mailto:\?/);
  });

  test('subject and body are encoded', () => {
    const url = buildMailtoUrl('a@b.com', 'Hello World', 'Pay ₹100');
    expect(url).toContain(encodeURIComponent('Hello World'));
    expect(url).toContain(encodeURIComponent('Pay ₹100'));
  });
});

// ── buildPayPageUrl ───────────────────────────────────────────────────────────
describe('buildPayPageUrl', () => {
  test('valid inputs with explicit origin produce encoded /pay URL', () => {
    const url = buildPayPageUrl({
      upiId: 'test@okicici',
      name: 'Sharma Traders',
      amount: 295,
      note: 'Invoice INV-0001',
      origin: 'https://billvault.example',
    });
    expect(url).toBe(
      'https://billvault.example/pay?pa=test%40okicici&pn=Sharma%20Traders&am=295.00&tn=Invoice%20INV-0001'
    );
  });

  test('encodes spaces and special characters safely', () => {
    const url = buildPayPageUrl({
      upiId: 'a.b-c@upi',
      name: 'R&D Goods & Co',
      amount: 125.5,
      note: 'Inv #10 / 2026 & Tax',
      origin: 'https://pay.test/',
    });
    expect(url).toMatch(/^https:\/\/pay\.test\/pay\?/);
    const parsed = new URL(url);
    expect(parsed.pathname).toBe('/pay');
    expect(parsed.searchParams.get('pa')).toBe('a.b-c@upi');
    expect(parsed.searchParams.get('pn')).toBe('R&D Goods & Co');
    expect(parsed.searchParams.get('am')).toBe('125.50');
    expect(parsed.searchParams.get('tn')).toBe('Inv #10 / 2026 & Tax');
  });

  test('defaults origin to window.location.origin when omitted', () => {
    const url = buildPayPageUrl({
      upiId: 'x@y',
      name: 'Test',
      amount: 100,
    });
    expect(url).toBe(`${window.location.origin}/pay?pa=x%40y&pn=Test&am=100.00`);
  });

  test('uses globalThis.__BILLVAULT_PUBLIC_URL__ or process.env.VITE_PUBLIC_URL when origin is omitted', () => {
    const prevGlobal = globalThis.__BILLVAULT_PUBLIC_URL__;
    const prevEnv = globalThis.process.env.VITE_PUBLIC_URL;
    try {
      globalThis.__BILLVAULT_PUBLIC_URL__ = 'https://demo.ngrok.io///';
      expect(
        buildPayPageUrl({ upiId: 'x@y', name: 'Test', amount: 100 })
      ).toBe('https://demo.ngrok.io/pay?pa=x%40y&pn=Test&am=100.00');

      delete globalThis.__BILLVAULT_PUBLIC_URL__;
      globalThis.process.env.VITE_PUBLIC_URL = 'https://billvault.vercel.app/';
      expect(
        buildPayPageUrl({ upiId: 'x@y', name: 'Test', amount: 100 })
      ).toBe('https://billvault.vercel.app/pay?pa=x%40y&pn=Test&am=100.00');

      // Explicit origin still overrides configured public URL
      expect(
        buildPayPageUrl({
          upiId: 'x@y',
          name: 'Test',
          amount: 100,
          origin: 'https://explicit.example',
        })
      ).toBe('https://explicit.example/pay?pa=x%40y&pn=Test&am=100.00');
    } finally {
      if (prevGlobal === undefined) {
        delete globalThis.__BILLVAULT_PUBLIC_URL__;
      } else {
        globalThis.__BILLVAULT_PUBLIC_URL__ = prevGlobal;
      }
      if (prevEnv === undefined) {
        delete globalThis.process.env.VITE_PUBLIC_URL;
      } else {
        globalThis.process.env.VITE_PUBLIC_URL = prevEnv;
      }
    }
  });

  test('returns null when origin is empty/null, UPI ID is invalid, or amount is invalid', () => {
    expect(
      buildPayPageUrl({ upiId: 'x@y', amount: 100, origin: '' })
    ).toBeNull();
    expect(
      buildPayPageUrl({ upiId: 'x@y', amount: 100, origin: null })
    ).toBeNull();
    expect(
      buildPayPageUrl({ upiId: 'not-valid', amount: 100, origin: 'https://x.com' })
    ).toBeNull();
    expect(
      buildPayPageUrl({ upiId: 'x@y', amount: 0, origin: 'https://x.com' })
    ).toBeNull();
    expect(
      buildPayPageUrl({ upiId: 'x@y', amount: -50, origin: 'https://x.com' })
    ).toBeNull();
    expect(
      buildPayPageUrl({ upiId: 'x@y', amount: 'abc', origin: 'https://x.com' })
    ).toBeNull();
  });
});

// ── buildPaymentMessage ───────────────────────────────────────────────────────
describe('buildPaymentMessage', () => {
  test('contains https pay link, UPI ID, and amount, and contains no upi:// link', () => {
    const msg = buildPaymentMessage({
      customerName: 'Riya Sharma',
      invoiceId: 'INV-0001',
      amountDue: 1500,
      dueDate: '2026-12-31',
      businessName: 'Sharma Traders',
      upiId: 'sharma@okicici',
      origin: 'https://billvault.example',
    });

    expect(msg).toContain('Dear Riya Sharma,');
    expect(msg).toContain('Amount Due: ₹1500.00');
    expect(msg).toContain('UPI ID: sharma@okicici');
    expect(msg).toContain(
      'Pay here: https://billvault.example/pay?pa=sharma%40okicici&pn=Sharma%20Traders&am=1500.00&tn=Invoice%20INV-0001'
    );
    expect(msg.endsWith(
      'Pay here: https://billvault.example/pay?pa=sharma%40okicici&pn=Sharma%20Traders&am=1500.00&tn=Invoice%20INV-0001'
    )).toBe(true);
    expect(msg).not.toContain('upi://');
  });

  test('omits Pay here line when the pay page URL cannot be built and keeps the rest', () => {
    const msg = buildPaymentMessage({
      customerName: 'Riya Sharma',
      invoiceId: 'INV-0001',
      amountDue: 1500,
      businessName: 'Sharma Traders',
      upiId: 'bad-upi',
      origin: 'https://billvault.example',
    });

    expect(msg).toContain('Dear Riya Sharma,');
    expect(msg).toContain('Amount Due: ₹1500.00');
    expect(msg).toContain('Thank you,\nSharma Traders');
    expect(msg).not.toContain('Pay here:');
    expect(msg).not.toContain('upi://');

    const msgExplicitNull = buildPaymentMessage({
      customerName: 'Riya Sharma',
      invoiceId: 'INV-0001',
      amountDue: 1500,
      businessName: 'Sharma Traders',
      upiId: 'sharma@okicici',
      payPageUrl: null,
    });
    expect(msgExplicitNull).toContain('UPI ID: sharma@okicici');
    expect(msgExplicitNull).toContain('Amount Due: ₹1500.00');
    expect(msgExplicitNull).not.toContain('Pay here:');
    expect(msgExplicitNull).not.toContain('upi://');
  });
});

// ── buildGmailComposeUrl ──────────────────────────────────────────────────────
describe('buildGmailComposeUrl', () => {
  test('includes encoded to, su, and body when email is valid', () => {
    const url = buildGmailComposeUrl(
      'riya@example.com',
      'Payment Request – INV-1',
      'Pay ₹100 & thanks'
    );
    expect(url).toMatch(/^https:\/\/mail\.google\.com\/mail\/\?view=cm&fs=1/);
    expect(url).toContain('to=riya%40example.com');
    expect(url).toContain(`su=${encodeURIComponent('Payment Request – INV-1')}`);
    expect(url).toContain(`body=${encodeURIComponent('Pay ₹100 & thanks')}`);
  });

  test('omits "to" when email is missing or invalid', () => {
    const urlInvalid = buildGmailComposeUrl('notvalid', 'Subject', 'Body here');
    expect(urlInvalid).toMatch(/^https:\/\/mail\.google\.com\/mail\/\?view=cm&fs=1/);
    expect(urlInvalid).not.toContain('&to=');
    expect(urlInvalid).toContain('su=Subject');
    expect(urlInvalid).toContain('body=Body%20here');

    const urlNull = buildGmailComposeUrl(null, 'Sub', 'Bod');
    expect(urlNull).not.toContain('&to=');
  });
});

