import {
  calculateLineItemTotal,
  calculateInvoiceTotals,
  calculateFinancialSummary,
  calculateMonthlyTrends,
  calculateMoMComparison,
  calculateTopCustomers,
  resolveInvoiceStatus,
  formatINR,
  normalizeNumericInput,
} from '../utils/invoiceUtils';
import {
  calculateTotalPaid,
  calculateRemaining,
  isOverdue,
  parseLocalDate,
} from '../utils/paymentUtils';

describe('invoiceUtils financial calculations', () => {
  test('calculates line item total and invoice subtotal, GST, discount, and grand total', () => {
    const items = [
      { id: 1, name: 'TMT Steel', quantity: 2, price: 62000 },
      { id: 2, name: 'PPC Cement', quantity: 200, price: 380 },
    ];

    expect(calculateLineItemTotal(items[0])).toBe(124000);
    expect(calculateLineItemTotal(items[1])).toBe(76000);

    const totals = calculateInvoiceTotals(items, 18, 5000);
    expect(totals.subtotal).toBe(200000);
    expect(totals.taxAmount).toBe(36000);
    expect(totals.discountAmount).toBe(5000);
    expect(totals.total).toBe(231000);
  });

  test('clamps invoice grand total to 0 when discount exceeds subtotal + tax', () => {
    const totals = calculateInvoiceTotals([{ quantity: 1, price: 100 }], 10, 500);
    expect(totals.total).toBe(0);
  });

  test('computes financial summary excluding DRAFT invoices and separating pending vs overdue', () => {
    const invoices = [
      { id: 'INV-0001', customerId: 1, date: '2026-08-10', dueDate: '2026-08-20', total: 10000, status: 'PAID' },
      { id: 'INV-0002', customerId: 2, date: '2026-09-01', dueDate: '2020-01-01', total: 15000, status: 'PENDING' },
      { id: 'INV-0003', customerId: 3, date: '2026-09-15', dueDate: '2099-12-31', total: 20000, status: 'PENDING' },
      { id: 'INV-0004', customerId: 3, date: '2026-09-20', dueDate: '2099-12-31', total: 50000, status: 'DRAFT' },
    ];
    const payments = [
      { id: 'PAY-1', invoiceId: 'INV-0001', amount: 10000, date: '2026-08-15' },
      { id: 'PAY-2', invoiceId: 'INV-0003', amount: 5000, date: '2026-09-16' },
    ];

    expect(resolveInvoiceStatus(invoices[3], payments)).toBe('DRAFT');
    expect(resolveInvoiceStatus(invoices[2], payments)).toBe('PARTIALLY PAID');
    expect(resolveInvoiceStatus(invoices[1], payments)).toBe('OVERDUE');

    const summary = calculateFinancialSummary(invoices, payments);
    expect(summary.activeInvoiceCount).toBe(3);
    expect(summary.draftCount).toBe(1);
    expect(summary.totalBilled).toBe(45000);
    expect(summary.totalReceived).toBe(15000);
    expect(summary.overdueAmount).toBe(15000);
    expect(summary.pendingAmount).toBe(15000);
    expect(summary.totalOutstanding).toBe(30000);
    expect(summary.collectionRate).toBe(33.3);
  });

  test('computes chronological monthly trends and real Month-over-Month deltas', () => {
    const invoices = [
      { id: 'INV-1', customerId: 1, date: '2026-09-10', total: 100000, status: 'PAID' },
      { id: 'INV-2', customerId: 2, date: '2026-10-10', total: 125000, status: 'PENDING' },
      { id: 'INV-3', customerId: 2, date: '2026-10-15', total: 20000, status: 'DRAFT' },
    ];
    const payments = [
      { id: 'P1', invoiceId: 'INV-1', amount: 100000, date: '2026-09-12' },
      { id: 'P2', invoiceId: 'INV-2', amount: 50000, date: '2026-10-15' },
    ];

    const trends = calculateMonthlyTrends(invoices, payments);
    expect(trends).toHaveLength(2);
    expect(trends[0]).toMatchObject({ monthKey: '2026-09', label: 'Sep 2026', billed: 100000, received: 100000, outstanding: 0 });
    expect(trends[1]).toMatchObject({ monthKey: '2026-10', label: 'Oct 2026', billed: 125000, received: 50000, outstanding: 75000 });

    const mom = calculateMoMComparison(trends);
    expect(mom.hasComparison).toBe(true);
    expect(mom.billedDeltaPct).toBe(25);
    expect(mom.receivedDeltaPct).toBe(-50);
    expect(mom.billedBadge.text).toBe('↑ +25% MoM');
    expect(mom.receivedBadge.text).toBe('↓ -50% MoM');
  });

  test('ranks top customers by total billed and formats INR cleanly', () => {
    const customers = [
      { id: 1, name: 'Alpha Infra' },
      { id: 2, name: 'Beta Builders' },
    ];
    const invoices = [
      { id: 'INV-1', customerId: 1, date: '2026-10-01', dueDate: '2099-12-31', total: 50000 },
      { id: 'INV-2', customerId: 2, date: '2026-10-05', dueDate: '2099-12-31', total: 120000 },
    ];
    const payments = [
      { id: 'P1', invoiceId: 'INV-2', amount: 90000, date: '2026-10-06' },
    ];

    const top = calculateTopCustomers(invoices, payments, customers, 5);
    expect(top).toHaveLength(2);
    expect(top[0]).toMatchObject({
      name: 'Beta Builders',
      totalBilled: 120000,
      totalPaid: 90000,
      outstanding: 30000,
      collectionRate: 75,
    });
    expect(formatINR(231000)).toBe('₹2,31,000');
  });

  test('prevents floating-point drift in paise math and invoice totals', () => {
    const payments = [
      { id: 'P1', invoiceId: 'INV-FP', amount: 0.1 },
      { id: 'P2', invoiceId: 'INV-FP', amount: 0.2 },
    ];
    expect(calculateTotalPaid(payments, 'INV-FP')).toBe(0.3);
    expect(calculateRemaining(100.3, 50.1)).toBe(50.2);

    const totals = calculateInvoiceTotals([{ quantity: 1, price: 100.1 }], 18, 0);
    expect(totals.taxAmount).toBe(18.02);
    expect(totals.total).toBe(118.12);
  });

  test('treats invoice due today as not overdue and parses YYYY-MM-DD in local time', () => {
    const refDate = new Date(2026, 11, 8, 17, 30, 0); // Dec 8, 2026 17:30 local
    expect(isOverdue({ dueDate: '2026-12-08', status: 'PENDING' }, refDate)).toBe(false);
    expect(isOverdue({ dueDate: '2026-12-07', status: 'PENDING' }, refDate)).toBe(true);
    expect(isOverdue({ dueDate: '2026-12-01', status: 'DRAFT' }, refDate)).toBe(false);

    const parsed = parseLocalDate('2026-12-08');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(8);
  });

  test('normalizeNumericInput strips leading zeros cleanly without breaking empty strings or decimals', () => {
    expect(normalizeNumericInput('')).toBe('');
    expect(normalizeNumericInput('0')).toBe('0');
    expect(normalizeNumericInput('05')).toBe('5');
    expect(normalizeNumericInput('052')).toBe('52');
    expect(normalizeNumericInput('00')).toBe('0');
    expect(normalizeNumericInput('00.5')).toBe('0.5');
    expect(normalizeNumericInput('0.5')).toBe('0.5');
    expect(normalizeNumericInput('-052')).toBe('-52');
    expect(normalizeNumericInput(null)).toBe('');
  });
});
