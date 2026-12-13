import {
  calculateTotalPaid,
  calculateRemaining,
  calculatePaymentStatus,
  parseLocalDate,
} from './paymentUtils';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Rounds a monetary amount to 2 decimal places safely.
 */
export function roundCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

/**
 * Formats a numeric value in Indian Rupee (INR) notation.
 */
export function formatINR(amount, { decimals = false } = {}) {
  const num = roundCurrency(amount);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 2,
  })}`;
}

/**
 * Parses a numeric value even when formatted with currency symbols or commas.
 */
export function parseNumericAmount(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value === null || value === undefined || value === '') return 0;
  const cleaned = String(value).replace(/[^0-9.-]+/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Computes line total for a single invoice item.
 */
export function calculateLineItemTotal(item) {
  if (!item) return 0;
  const qty = Number(item.quantity);
  const price = Number(item.price);
  if (Number.isFinite(qty) && Number.isFinite(price)) {
    return roundCurrency(qty * price);
  }
  if (item.amount !== undefined && item.amount !== null) {
    return roundCurrency(parseNumericAmount(item.amount));
  }
  return 0;
}

/**
 * Computes subtotal, GST tax amount, discount, and grand total for an invoice.
 */
export function calculateInvoiceTotals(items = [], taxRate = 0, discount = 0) {
  const safeItems = Array.isArray(items) ? items : [];
  const subtotal = roundCurrency(
    safeItems.reduce((sum, item) => sum + calculateLineItemTotal(item), 0)
  );
  const cleanTaxRate = Math.max(0, Number(taxRate) || 0);
  const taxAmount = roundCurrency((subtotal * cleanTaxRate) / 100);
  const discountAmount = Math.max(0, roundCurrency(discount));
  const total = Math.max(0, roundCurrency(subtotal + taxAmount - discountAmount));

  return {
    subtotal,
    taxRate: cleanTaxRate,
    taxAmount,
    discountAmount,
    total,
  };
}

/**
 * Resolves live invoice status while preserving DRAFT and CANCELLED invoices.
 */
export function resolveInvoiceStatus(invoice, payments = []) {
  if (!invoice) return 'PENDING';
  if (typeof invoice.status === 'string') {
    const upper = invoice.status.trim().toUpperCase();
    if (upper === 'DRAFT' || upper === 'CANCELLED') {
      return upper;
    }
  }
  const totalPaid = calculateTotalPaid(payments, invoice.id);
  return calculatePaymentStatus(invoice, totalPaid);
}

/**
 * Resolves a customer display name from customers list or invoice metadata.
 */
export function resolveCustomerName(customerId, customers = [], fallbackName = '') {
  const safeCustomers = Array.isArray(customers) ? customers : [];
  const found = safeCustomers.find(
    (c) => String(c.id) === String(customerId) || c.name === customerId
  );
  if (found?.name) return found.name;
  if (fallbackName) return fallbackName;
  return customerId ? String(customerId) : 'Customer';
}

/**
 * Aggregates portfolio-level financial KPIs from invoices and payments.
 */
export function calculateFinancialSummary(invoices = [], payments = []) {
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const safePayments = Array.isArray(payments) ? payments : [];

  let totalBilled = 0;
  let totalReceivedFromInvoices = 0;
  let pendingAmount = 0;
  let overdueAmount = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let overdueCount = 0;
  let draftCount = 0;
  let draftAmount = 0;
  let activeInvoiceCount = 0;

  for (const inv of safeInvoices) {
    if (!inv) continue;
    const invTotal = Math.max(0, parseNumericAmount(inv.total));
    const status = resolveInvoiceStatus(inv, safePayments);

    if (status === 'DRAFT' || status === 'CANCELLED') {
      if (status === 'DRAFT') {
        draftCount += 1;
        draftAmount = roundCurrency(draftAmount + invTotal);
      }
      continue;
    }

    activeInvoiceCount += 1;
    totalBilled = roundCurrency(totalBilled + invTotal);

    const paidForInv = roundCurrency(calculateTotalPaid(safePayments, inv.id));
    totalReceivedFromInvoices = roundCurrency(totalReceivedFromInvoices + paidForInv);

    const remaining = calculateRemaining(invTotal, paidForInv);

    if (status === 'PAID') {
      paidCount += 1;
    } else if (status === 'OVERDUE') {
      overdueCount += 1;
      overdueAmount = roundCurrency(overdueAmount + remaining);
    } else {
      pendingCount += 1;
      pendingAmount = roundCurrency(pendingAmount + remaining);
    }
  }

  // Sum all recorded payments directly so cash flow accounts for every logged payment
  const totalPaymentsRecorded = roundCurrency(
    safePayments.reduce((sum, p) => sum + Math.max(0, parseNumericAmount(p?.amount)), 0)
  );
  const totalReceived = safePayments.length > 0 ? totalPaymentsRecorded : totalReceivedFromInvoices;
  const totalOutstanding = roundCurrency(pendingAmount + overdueAmount);
  const collectionRate = totalBilled > 0
    ? Math.min(100, Math.round((totalReceived / totalBilled) * 1000) / 10)
    : 0;
  const averageInvoiceValue = activeInvoiceCount > 0
    ? roundCurrency(totalBilled / activeInvoiceCount)
    : 0;

  return {
    totalBilled,
    totalReceived,
    totalOutstanding,
    pendingAmount,
    overdueAmount,
    paidCount,
    pendingCount,
    overdueCount,
    draftCount,
    draftAmount,
    activeInvoiceCount,
    collectionRate,
    averageInvoiceValue,
  };
}

/**
 * Extracts a YYYY-MM month key from a date string safely.
 */
export function getMonthKey(dateString) {
  if (!dateString) return null;
  const str = String(dateString).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) {
    const monthNum = Number(isoMatch[2]);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${isoMatch[1]}-${isoMatch[2]}`;
    }
  }
  const parsed = parseLocalDate(str);
  if (!parsed) return null;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Formats a YYYY-MM key into a short readable label like "Oct 2026".
 */
export function formatMonthLabel(monthKey) {
  if (!monthKey) return '';
  const [yearStr, monthStr] = String(monthKey).split('-');
  const monthIndex = Number(monthStr) - 1;
  if (!yearStr || monthIndex < 0 || monthIndex > 11) return monthKey;
  return `${MONTH_NAMES[monthIndex]} ${yearStr}`;
}

/**
 * Groups invoices and payments chronologically by month for revenue/cash flow charts.
 */
export function calculateMonthlyTrends(invoices = [], payments = [], monthsLimit = null) {
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const safePayments = Array.isArray(payments) ? payments : [];
  const monthMap = new Map();

  function ensureBucket(monthKey) {
    if (!monthMap.has(monthKey)) {
      monthMap.set(monthKey, {
        monthKey,
        label: formatMonthLabel(monthKey),
        shortLabel: formatMonthLabel(monthKey).split(' ')[0],
        billed: 0,
        received: 0,
        invoiceCount: 0,
        paymentCount: 0,
      });
    }
    return monthMap.get(monthKey);
  }

  for (const inv of safeInvoices) {
    if (!inv) continue;
    if (typeof inv.status === 'string') {
      const upper = inv.status.trim().toUpperCase();
      if (upper === 'DRAFT' || upper === 'CANCELLED') {
        continue;
      }
    }
    const key = getMonthKey(inv.date);
    if (!key) continue;
    const bucket = ensureBucket(key);
    bucket.billed = roundCurrency(bucket.billed + Math.max(0, parseNumericAmount(inv.total)));
    bucket.invoiceCount += 1;
  }

  for (const p of safePayments) {
    if (!p) continue;
    const key = getMonthKey(p.date);
    if (!key) continue;
    const bucket = ensureBucket(key);
    bucket.received = roundCurrency(bucket.received + Math.max(0, parseNumericAmount(p.amount)));
    bucket.paymentCount += 1;
  }

  const sorted = Array.from(monthMap.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((entry) => ({
      ...entry,
      outstanding: Math.max(0, roundCurrency(entry.billed - entry.received)),
      collectionRate: entry.billed > 0
        ? Math.min(100, Math.round((entry.received / entry.billed) * 1000) / 10)
        : (entry.received > 0 ? 100 : 0),
    }));

  if (monthsLimit && monthsLimit > 0 && sorted.length > monthsLimit) {
    return sorted.slice(-monthsLimit);
  }
  return sorted;
}

/**
 * Calculates percentage change between two values safely.
 */
function computePercentChange(current, previous) {
  if (previous <= 0) {
    return current > 0 ? null : 0;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function formatTrendBadge(deltaPct, fallbackText) {
  if (deltaPct === null || deltaPct === undefined) {
    return { text: fallbackText, direction: 'neutral' };
  }
  if (deltaPct > 0) {
    return { text: `↑ +${deltaPct}% MoM`, direction: 'up' };
  }
  if (deltaPct < 0) {
    return { text: `↓ ${deltaPct}% MoM`, direction: 'down' };
  }
  return { text: '0% MoM', direction: 'neutral' };
}

/**
 * Computes real Month-over-Month (MoM) comparisons from the monthly trends series.
 */
export function calculateMoMComparison(monthlyTrends = []) {
  if (!Array.isArray(monthlyTrends) || monthlyTrends.length < 2) {
    const single = Array.isArray(monthlyTrends) && monthlyTrends.length === 1 ? monthlyTrends[0] : null;
    return {
      hasComparison: false,
      currentMonth: single?.label || null,
      previousMonth: null,
      billedDeltaPct: null,
      receivedDeltaPct: null,
      billedBadge: { text: single ? `${single.label}` : 'No data yet', direction: 'neutral' },
      receivedBadge: { text: single ? `${single.label}` : 'No data yet', direction: 'neutral' },
    };
  }

  const previous = monthlyTrends[monthlyTrends.length - 2];
  const current = monthlyTrends[monthlyTrends.length - 1];

  const billedDeltaPct = computePercentChange(current.billed, previous.billed);
  const receivedDeltaPct = computePercentChange(current.received, previous.received);

  return {
    hasComparison: true,
    currentMonth: current.label,
    previousMonth: previous.label,
    billedDeltaPct,
    receivedDeltaPct,
    billedBadge: formatTrendBadge(billedDeltaPct, `New in ${current.shortLabel}`),
    receivedBadge: formatTrendBadge(receivedDeltaPct, `New in ${current.shortLabel}`),
  };
}

/**
 * Ranks top customers by total billed amount, including paid, outstanding, and overdue metrics.
 */
export function calculateTopCustomers(invoices = [], payments = [], customers = [], limit = 5) {
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const safePayments = Array.isArray(payments) ? payments : [];
  const safeCustomers = Array.isArray(customers) ? customers : [];
  const customerMap = new Map();

  for (const inv of safeInvoices) {
    if (!inv) continue;
    const status = resolveInvoiceStatus(inv, safePayments);
    if (status === 'DRAFT' || status === 'CANCELLED') continue;

    const matchedCustomer = safeCustomers.find(
      (c) => String(c.id) === String(inv.customerId) || c.name === inv.customerId
    );
    const key = matchedCustomer ? String(matchedCustomer.id) : String(inv.customerId || inv.customerName || 'unknown');
    const name = matchedCustomer?.name || inv.customerName || (inv.customerId ? String(inv.customerId) : 'Customer');

    if (!customerMap.has(key)) {
      customerMap.set(key, {
        customerId: matchedCustomer?.id ?? inv.customerId ?? key,
        name,
        invoiceCount: 0,
        totalBilled: 0,
        totalPaid: 0,
        outstanding: 0,
        overdueAmount: 0,
      });
    }

    const entry = customerMap.get(key);
    const invTotal = Math.max(0, parseNumericAmount(inv.total));
    const paidForInv = roundCurrency(calculateTotalPaid(safePayments, inv.id));
    const remaining = calculateRemaining(invTotal, paidForInv);

    entry.invoiceCount += 1;
    entry.totalBilled = roundCurrency(entry.totalBilled + invTotal);
    entry.totalPaid = roundCurrency(entry.totalPaid + Math.min(invTotal, paidForInv));
    entry.outstanding = roundCurrency(entry.outstanding + remaining);
    if (status === 'OVERDUE') {
      entry.overdueAmount = roundCurrency(entry.overdueAmount + remaining);
    }
  }

  const ranked = Array.from(customerMap.values())
    .map((item) => ({
      ...item,
      collectionRate: item.totalBilled > 0
        ? Math.min(100, Math.round((item.totalPaid / item.totalBilled) * 1000) / 10)
        : 0,
    }))
    .sort((a, b) => (b.totalBilled - a.totalBilled) || (b.totalPaid - a.totalPaid));

  if (limit && limit > 0) {
    return ranked.slice(0, limit);
  }
  return ranked;
}

/**
 * Strips redundant leading zeros (e.g. "052" -> "52", "00" -> "0")
 * while keeping empty strings and decimal inputs ("0.5", ".5") intact.
 */
export function normalizeNumericInput(raw) {
  if (raw === null || raw === undefined) return '';
  const value = String(raw);
  if (value === '') return '';
  return value.replace(/^(-?)0+(?=\d)/, '$1');
}

/**
 * Selects a standalone "0" on focus so typing replaces it instead of appending.
 */
export function handleNumericFocus(e) {
  const target = e?.target;
  if (target && String(target.value) === '0' && typeof target.select === 'function') {
    target.select();
  }
}
