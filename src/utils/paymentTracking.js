import {
  calculateTotalPaid,
  calculateRemaining,
  calculatePaymentStatus,
  resolveInvoiceCustomer,
  formatInvoiceId,
} from './paymentUtils';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toPaise(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function fromPaise(paise) {
  return Math.round(paise) / 100;
}

export function parseLocalDate(input) {
  if (input instanceof Date) {
    if (isNaN(input.getTime())) return null;
    return new Date(input.getFullYear(), input.getMonth(), input.getDate());
  }
  if (typeof input !== 'string') return null;

  const trimmed = input.trim();
  const match = DATE_RE.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function diffLocalDays(startDate, endDate) {
  const startUtc = Date.UTC(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate()
  );
  const endUtc = Date.UTC(
    endDate.getFullYear(),
    endDate.getMonth(),
    endDate.getDate()
  );
  return Math.round((endUtc - startUtc) / 86400000);
}

export function normalizePaymentMethod(method) {
  const clean = String(method || '').trim().toLowerCase();
  if (clean === 'cash') return 'Cash';
  if (clean === 'upi') return 'UPI';
  if (clean === 'card') return 'Card';
  if (clean === 'bank transfer' || clean === 'banktransfer') {
    return 'Bank Transfer';
  }
  return 'Other';
}

function isDraftInvoice(invoice) {
  return (
    typeof invoice?.status === 'string' &&
    invoice.status.trim().toUpperCase() === 'DRAFT'
  );
}

export function buildTransactions(payments, invoices, customers) {
  const safePayments = Array.isArray(payments) ? payments : [];
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const safeCustomers = Array.isArray(customers) ? customers : [];

  const invoiceById = new Map();
  for (const inv of safeInvoices) {
    if (inv && inv.id !== undefined && inv.id !== null) {
      invoiceById.set(String(inv.id), inv);
    }
  }

  const invoiceMetaCache = new Map();
  function getInvoiceMeta(invoice) {
    const key = String(invoice.id);
    if (invoiceMetaCache.has(key)) return invoiceMetaCache.get(key);

    const totalPaid = calculateTotalPaid(safePayments, invoice.id);
    const status = isDraftInvoice(invoice)
      ? 'DRAFT'
      : calculatePaymentStatus(invoice, totalPaid);
    const customerName =
      resolveInvoiceCustomer(invoice, safeCustomers).name || 'Unknown';
    const meta = {
      invoiceLabel: formatInvoiceId(invoice.id),
      customerName,
      invoiceStatus: status,
    };
    invoiceMetaCache.set(key, meta);
    return meta;
  }

  return safePayments
    .filter((p) => p && typeof p === 'object')
    .map((payment) => {
      const linkedInvoice =
        payment.invoiceId !== undefined && payment.invoiceId !== null
          ? invoiceById.get(String(payment.invoiceId))
          : undefined;

      const rawMethod =
        payment.method !== undefined && payment.method !== null
          ? String(payment.method).trim()
          : '';
      const amount = fromPaise(toPaise(payment.amount));

      if (linkedInvoice) {
        const meta = getInvoiceMeta(linkedInvoice);
        return {
          id: payment.id,
          date: payment.date || '',
          method: rawMethod || 'Other',
          amount,
          invoiceId: payment.invoiceId,
          invoiceLabel: meta.invoiceLabel,
          customerName: meta.customerName,
          invoiceStatus: meta.invoiceStatus,
        };
      }

      return {
        id: payment.id,
        date: payment.date || '',
        method: rawMethod || 'Other',
        amount,
        invoiceId: payment.invoiceId ?? '',
        invoiceLabel: formatInvoiceId(payment.invoiceId) || '',
        customerName: 'Unknown',
        invoiceStatus: null,
      };
    });
}

export function filterTransactions(
  rows,
  { search = '', method = 'All', status = 'All', from = '', to = '' } = {}
) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const term = String(search || '').trim().toLowerCase();
  const methodNorm = String(method || '').trim();
  const filterByMethod =
    methodNorm !== '' && methodNorm.toLowerCase() !== 'all';
  const expectedMethod = filterByMethod
    ? normalizePaymentMethod(methodNorm)
    : '';
  const statusNorm = String(status || '').trim().toUpperCase();
  const filterByStatus = statusNorm !== '' && statusNorm !== 'ALL';

  const fromDate = parseLocalDate(from);
  const toDate = parseLocalDate(to);

  return safeRows.filter((row) => {
    if (!row) return false;

    if (term) {
      const matchesId = String(row.id || '').toLowerCase().includes(term);
      const matchesInvId = String(row.invoiceId || '')
        .toLowerCase()
        .includes(term);
      const matchesInvLabel = String(row.invoiceLabel || '')
        .toLowerCase()
        .includes(term);
      const matchesCustomer = String(row.customerName || '')
        .toLowerCase()
        .includes(term);
      if (!matchesId && !matchesInvId && !matchesInvLabel && !matchesCustomer) {
        return false;
      }
    }

    if (filterByMethod && normalizePaymentMethod(row.method) !== expectedMethod) {
      return false;
    }

    if (filterByStatus) {
      const rowStatus = row.invoiceStatus
        ? String(row.invoiceStatus).trim().toUpperCase()
        : '';
      if (rowStatus !== statusNorm) return false;
    }

    if (fromDate || toDate) {
      const rowDate = parseLocalDate(row.date);
      if (!rowDate) return false;
      if (fromDate && rowDate.getTime() < fromDate.getTime()) return false;
      if (toDate && rowDate.getTime() > toDate.getTime()) return false;
    }

    return true;
  });
}

export function sortTransactions(rows, { key = 'date', dir } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const effectiveKey = key || 'date';
  const effectiveDir =
    dir === 'asc' || dir === 'desc'
      ? dir
      : effectiveKey === 'date'
        ? 'desc'
        : 'asc';

  return safeRows
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const rowA = a.item;
      const rowB = b.item;

      let cmp = 0;
      if (effectiveKey === 'date') {
        const dateA = parseLocalDate(rowA?.date);
        const dateB = parseLocalDate(rowB?.date);
        if (!dateA && !dateB) {
          cmp = 0;
        } else if (!dateA) {
          return 1;
        } else if (!dateB) {
          return -1;
        } else {
          cmp =
            effectiveDir === 'asc'
              ? dateA.getTime() - dateB.getTime()
              : dateB.getTime() - dateA.getTime();
        }
      } else if (effectiveKey === 'amount') {
        const diff = toPaise(rowA?.amount) - toPaise(rowB?.amount);
        cmp = effectiveDir === 'asc' ? diff : -diff;
      } else if (effectiveKey === 'customer') {
        const nameA = String(rowA?.customerName || '').trim().toLowerCase();
        const nameB = String(rowB?.customerName || '').trim().toLowerCase();
        const rawCmp = nameA.localeCompare(nameB);
        cmp = effectiveDir === 'asc' ? rawCmp : -rawCmp;
      }

      return cmp !== 0 ? cmp : a.index - b.index;
    })
    .map((entry) => entry.item);
}

export function paginate(rows, page = 1, pageSize = 10) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeSize = Math.max(1, Math.floor(Number(pageSize) || 10));
  const total = safeRows.length;
  const pageCount = Math.max(1, Math.ceil(total / safeSize));
  const numericPage = Math.floor(Number(page) || 1);
  const clampedPage = Math.min(pageCount, Math.max(1, numericPage));

  if (total === 0) {
    return {
      items: [],
      page: 1,
      pageCount: 1,
      total: 0,
      from: 0,
      to: 0,
    };
  }

  const startIndex = (clampedPage - 1) * safeSize;
  const items = safeRows.slice(startIndex, startIndex + safeSize);
  return {
    items,
    page: clampedPage,
    pageCount,
    total,
    from: startIndex + 1,
    to: startIndex + items.length,
  };
}

export function buildOutstanding(invoices, payments, customers, today = new Date()) {
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const safePayments = Array.isArray(payments) ? payments : [];
  const safeCustomers = Array.isArray(customers) ? customers : [];
  const refDate = parseLocalDate(today) || parseLocalDate(new Date());

  const rows = [];

  for (const inv of safeInvoices) {
    if (!inv || inv.id === undefined || inv.id === null) continue;
    if (isDraftInvoice(inv)) continue;

    const total = fromPaise(toPaise(inv.total));
    const paid = fromPaise(toPaise(calculateTotalPaid(safePayments, inv.id)));
    const remaining = calculateRemaining(total, paid);

    if (remaining <= 0) continue;

    const dueDateStr = inv.dueDate || '';
    const dueDateObj = parseLocalDate(dueDateStr);
    const dayDiff = dueDateObj ? diffLocalDays(dueDateObj, refDate) : null;
    const daysOverdue = dayDiff !== null && dayDiff > 0 ? dayDiff : 0;
    const dueInDays =
      dayDiff !== null && dayDiff <= 0 ? (dayDiff === 0 ? 0 : -dayDiff) : null;

    let status;
    if (toPaise(paid) > 0) {
      status = calculatePaymentStatus(inv, paid);
    } else if (daysOverdue > 0) {
      status = 'OVERDUE';
    } else {
      status = calculatePaymentStatus({ ...inv, dueDate: '' }, 0);
    }

    const customerName =
      resolveInvoiceCustomer(inv, safeCustomers).name || 'Unknown';

    rows.push({
      invoiceId: inv.id,
      label: formatInvoiceId(inv.id),
      customerName,
      dueDate: dueDateStr,
      total,
      paid,
      remaining,
      status,
      daysOverdue,
      dueInDays,
      _dueSortMs: dueDateObj ? dueDateObj.getTime() : null,
    });
  }

  rows.sort((a, b) => {
    const aOverdue = a.daysOverdue > 0;
    const bOverdue = b.daysOverdue > 0;
    if (aOverdue && !bOverdue) return -1;
    if (!aOverdue && bOverdue) return 1;
    if (aOverdue && bOverdue) {
      if (b.daysOverdue !== a.daysOverdue) {
        return b.daysOverdue - a.daysOverdue;
      }
    }

    if (a._dueSortMs !== null && b._dueSortMs !== null) {
      if (a._dueSortMs !== b._dueSortMs) {
        return a._dueSortMs - b._dueSortMs;
      }
    } else if (a._dueSortMs !== null) {
      return -1;
    } else if (b._dueSortMs !== null) {
      return 1;
    }

    return String(a.label).localeCompare(String(b.label));
  });

  return rows.map((row) => {
    const cleanRow = { ...row };
    delete cleanRow._dueSortMs;
    return cleanRow;
  });
}

export function groupOutstandingByCustomer(rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const groups = new Map();

  for (const row of safeRows) {
    if (!row) continue;
    const displayName = String(row.customerName || 'Unknown').trim() || 'Unknown';
    const key = displayName.toLowerCase();
    const remainingPaise = toPaise(row.remaining);
    const isRowOverdue =
      row.daysOverdue > 0 ||
      String(row.status || '').trim().toUpperCase() === 'OVERDUE';
    const overduePaise = isRowOverdue ? remainingPaise : 0;
    const dueObj = parseLocalDate(row.dueDate);

    if (!groups.has(key)) {
      groups.set(key, {
        customerName: displayName,
        invoiceCount: 0,
        totalOutstandingPaise: 0,
        overdueAmountPaise: 0,
        oldestDueDate: null,
        oldestDueMs: null,
      });
    }

    const group = groups.get(key);
    group.invoiceCount += 1;
    group.totalOutstandingPaise += remainingPaise;
    group.overdueAmountPaise += overduePaise;

    if (dueObj) {
      const ms = dueObj.getTime();
      if (group.oldestDueMs === null || ms < group.oldestDueMs) {
        group.oldestDueMs = ms;
        group.oldestDueDate = String(row.dueDate).trim();
      }
    }
  }

  return Array.from(groups.values())
    .sort((a, b) => {
      if (b.totalOutstandingPaise !== a.totalOutstandingPaise) {
        return b.totalOutstandingPaise - a.totalOutstandingPaise;
      }
      return a.customerName.localeCompare(b.customerName);
    })
    .map((g) => ({
      customerName: g.customerName,
      invoiceCount: g.invoiceCount,
      totalOutstanding: fromPaise(g.totalOutstandingPaise),
      overdueAmount: fromPaise(g.overdueAmountPaise),
      oldestDueDate: g.oldestDueDate,
    }));
}

export function getPaymentAnalytics(payments, invoices, today = new Date()) {
  const safePayments = Array.isArray(payments) ? payments : [];
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const refDate = parseLocalDate(today) || parseLocalDate(new Date());

  const thisYear = refDate.getFullYear();
  const thisMonth = refDate.getMonth();
  const lastYear = thisMonth === 0 ? thisYear - 1 : thisYear;
  const lastMonth = thisMonth === 0 ? 11 : thisMonth - 1;

  const invoiceById = new Map();
  let totalBilledPaise = 0;
  for (const inv of safeInvoices) {
    if (!inv || inv.id === undefined || inv.id === null) continue;
    invoiceById.set(String(inv.id), inv);
    if (!isDraftInvoice(inv)) {
      totalBilledPaise += toPaise(inv.total);
    }
  }

  let collectedThisMonthPaise = 0;
  let collectedLastMonthPaise = 0;
  let totalCollectedPaise = 0;
  let paymentCount = 0;
  let totalDays = 0;
  let daysCount = 0;

  for (const p of safePayments) {
    if (!p || typeof p !== 'object') continue;
    const amtPaise = toPaise(p.amount);
    totalCollectedPaise += amtPaise;
    paymentCount += 1;

    const pDate = parseLocalDate(p.date);
    if (pDate) {
      if (pDate.getFullYear() === thisYear && pDate.getMonth() === thisMonth) {
        collectedThisMonthPaise += amtPaise;
      } else if (
        pDate.getFullYear() === lastYear &&
        pDate.getMonth() === lastMonth
      ) {
        collectedLastMonthPaise += amtPaise;
      }

      if (p.invoiceId !== undefined && p.invoiceId !== null) {
        const inv = invoiceById.get(String(p.invoiceId));
        const invDate = parseLocalDate(inv?.date);
        if (invDate) {
          totalDays += diffLocalDays(invDate, pDate);
          daysCount += 1;
        }
      }
    }
  }

  const changePercent =
    collectedLastMonthPaise === 0
      ? null
      : Math.round(
          ((collectedThisMonthPaise - collectedLastMonthPaise) /
            collectedLastMonthPaise) *
            1000
        ) / 10;

  const averagePayment =
    paymentCount > 0 ? fromPaise(Math.round(totalCollectedPaise / paymentCount)) : 0;

  const totalBilled = fromPaise(totalBilledPaise);
  const totalCollected = fromPaise(totalCollectedPaise);

  const collectionRate =
    totalBilledPaise > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((totalCollectedPaise / totalBilledPaise) * 1000) / 10
          )
        )
      : 0;

  const averageDaysToPay =
    daysCount > 0 ? Math.round((totalDays / daysCount) * 10) / 10 : null;

  return {
    collectedThisMonth: fromPaise(collectedThisMonthPaise),
    collectedLastMonth: fromPaise(collectedLastMonthPaise),
    changePercent,
    averagePayment,
    paymentCount,
    totalBilled,
    totalCollected,
    collectionRate,
    averageDaysToPay,
  };
}
