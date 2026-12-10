/**
 * Parses an ISO date string (YYYY-MM-DD) into a local calendar midnight Date
 * to prevent UTC vs local timezone day-shift bugs.
 */
export function parseLocalDate(dateString) {
  if (!dateString) return null;
  const str = String(dateString).trim();
  const isoDateOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const month = Number(isoDateOnly[2]) - 1;
    const day = Number(isoDateOnly[3]);
    const dt = new Date(year, month, day);
    if (
      dt.getFullYear() === year &&
      dt.getMonth() === month &&
      dt.getDate() === day
    ) {
      return dt;
    }
    return null;
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Sums all recorded payments for a given invoice ID using integer paise math.
 */
export function calculateTotalPaid(payments, invoiceId) {
  const totalPaise = (payments || []).reduce((sumPaise, payment) => {
    if (!payment) return sumPaise;
    if (payment.invoiceId === invoiceId || String(payment.invoiceId) === String(invoiceId)) {
      const amtPaise = Math.round((Number(payment.amount) || 0) * 100);
      return sumPaise + Math.max(0, amtPaise);
    }
    return sumPaise;
  }, 0);
  return totalPaise / 100;
}

/**
 * Computes remaining unpaid balance in rupees using integer paise precision.
 */
export function calculateRemaining(invoiceTotal, totalPaid) {
  const totalPaise = Math.round((Number(invoiceTotal) || 0) * 100);
  const paidPaise = Math.round((Number(totalPaid) || 0) * 100);
  const remainingPaise = Math.max(0, totalPaise - paidPaise);
  return remainingPaise / 100;
}

/**
 * Determines whether an invoice is strictly past its due date (local calendar day).
 * Invoices due today are NOT considered overdue.
 */
export function isOverdue(invoice, referenceDate = new Date()) {
  if (!invoice || !invoice.dueDate) return false;
  const rawStatus = typeof invoice.status === "string" ? invoice.status.trim().toUpperCase() : "";
  if (rawStatus === "DRAFT" || rawStatus === "CANCELLED") return false;

  const dueMidnight = parseLocalDate(invoice.dueDate);
  if (!dueMidnight) return false;

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  return todayMidnight.getTime() > dueMidnight.getTime();
}

/**
 * Resolves live payment status for an invoice.
 */
export function calculatePaymentStatus(invoice, totalPaid) {
  if (!invoice) {
    return "PENDING";
  }

  const rawStatus = typeof invoice.status === "string" ? invoice.status.trim().toUpperCase() : "";
  if (rawStatus === "DRAFT" || rawStatus === "CANCELLED") {
    return rawStatus;
  }

  if (invoice.total === undefined || invoice.total === null) {
    return "PENDING";
  }

  const totalPaise = Math.round((Number(invoice.total) || 0) * 100);
  const paidPaise = Math.round((Number(totalPaid) || 0) * 100);

  if (paidPaise >= totalPaise) {
    return "PAID";
  }

  if (paidPaise > 0) {
    return "PARTIALLY PAID";
  }

  if (isOverdue(invoice)) {
    return "OVERDUE";
  }

  return "PENDING";
}

export function reconcileInvoices(invoices, payments) {
  if (!Array.isArray(invoices)) {
    return [];
  }

  const safePayments = Array.isArray(payments) ? payments : [];
  const diffs = [];

  for (const invoice of invoices) {
    if (!invoice || !invoice.id) continue;

    if (typeof invoice.status === "string") {
      const upper = invoice.status.trim().toUpperCase();
      if (upper === "DRAFT" || upper === "CANCELLED") {
        continue;
      }
    }

    const totalPaid = calculateTotalPaid(safePayments, invoice.id);
    const expectedStatus = calculatePaymentStatus(invoice, totalPaid);

    if (invoice.status !== expectedStatus) {
      diffs.push({
        id: invoice.id,
        status: expectedStatus,
      });
    }
  }

  return diffs;
}

export function formatInvoiceId(id) {
  if (!id) return '';
  const match = String(id).match(/^INV-(\d+)$/);
  if (match) {
    return `INV-${match[1].padStart(4, '0')}`;
  }
  return id;
}

function firstNonEmpty(...values) {
  for (const val of values) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (str !== '') return str;
  }
  return '';
}

export function resolveInvoiceCustomer(invoice, customers) {
  if (!invoice || typeof invoice !== 'object') {
    return { name: '', phone: '', email: '', address: '' };
  }

  const list = Array.isArray(customers) ? customers : [];
  const rawId = invoice.customerId;
  const hasCustomerId =
    rawId !== null && rawId !== undefined && String(rawId).trim() !== '';
  const idStr = hasCustomerId ? String(rawId) : '';
  const idTrimmed = idStr.trim();
  const idLower = idTrimmed.toLowerCase();

  const matchedById = hasCustomerId
    ? list.find(
        (c) =>
          c &&
          c.id !== null &&
          c.id !== undefined &&
          String(c.id) === idStr
      )
    : undefined;

  const matchedByName =
    !matchedById && hasCustomerId
      ? list.find(
          (c) =>
            c &&
            typeof c.name === 'string' &&
            c.name.trim().toLowerCase() === idLower
        )
      : undefined;

  const record = matchedById || matchedByName || null;

  const rawNameFallback =
    !matchedById && hasCustomerId && !/^\d+$/.test(idTrimmed) ? idTrimmed : '';

  return {
    name: firstNonEmpty(record?.name, invoice.customerName, rawNameFallback),
    phone: firstNonEmpty(record?.phone, invoice.customerPhone),
    email: firstNonEmpty(record?.email, invoice.customerEmail),
    address: firstNonEmpty(record?.address, invoice.customerAddress),
  };
}
