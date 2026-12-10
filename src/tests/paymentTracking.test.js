import {
  buildTransactions,
  filterTransactions,
  sortTransactions,
  paginate,
  buildOutstanding,
  groupOutstandingByCustomer,
  getPaymentAnalytics,
} from '../utils/paymentTracking';

const CUSTOMERS = [
  { id: 'C-1', name: 'Acme Builders' },
  { id: 102, name: 'Beta Traders' },
];

const INVOICES = [
  {
    id: 'INV-1',
    customerId: 'C-1',
    date: '2026-10-01',
    dueDate: '2026-10-15',
    total: 1000,
    status: 'PENDING',
  },
  {
    id: 'INV-2',
    customerId: 'Beta Traders',
    date: '2026-10-10',
    dueDate: '2026-11-30',
    total: 500.3,
    status: 'PENDING',
  },
  {
    id: 'INV-DRAFT',
    customerId: 'C-1',
    date: '2026-10-12',
    dueDate: '2026-10-20',
    total: 9999,
    status: 'dRaFt',
  },
  {
    id: 'INV-PAID',
    customerId: 'C-1',
    date: '2026-10-02',
    dueDate: '2026-10-10',
    total: 300,
    status: 'PAID',
  },
];

describe('paymentTracking pure utilities', () => {
  describe('buildTransactions', () => {
    test('builds transaction rows with formatted invoice labels, customer resolution, invoice status from all payments, and handles orphan payments', () => {
      const payments = [
        { id: 'P-1', invoiceId: 'INV-1', date: '2026-10-05', method: 'UPI', amount: 400 },
        { id: 'P-2', invoiceId: 'INV-1', date: '2026-10-12', method: 'Cash', amount: 600 },
        { id: 'P-3', invoiceId: 'INV-2', date: '2026-10-20', method: 'Cheque', amount: 0.1 },
        { id: 'P-4', invoiceId: 'INV-2', date: '2026-10-21', method: 'upi', amount: 0.2 },
        { id: 'P-ORPHAN', invoiceId: 'INV-999', date: '2026-10-25', method: '', amount: 250 },
      ];

      const rows = buildTransactions(payments, INVOICES, CUSTOMERS);
      expect(rows).toHaveLength(5);

      expect(rows[0]).toEqual({
        id: 'P-1',
        date: '2026-10-05',
        method: 'UPI',
        amount: 400,
        invoiceId: 'INV-1',
        invoiceLabel: 'INV-0001',
        customerName: 'Acme Builders',
        invoiceStatus: 'PAID',
      });

      // Partial payments sum cleanly in paise: 0.1 + 0.2 = 0.3 (< 500.3)
      expect(rows[2].customerName).toBe('Beta Traders');
      expect(rows[2].amount).toBe(0.1);
      expect(rows[2].invoiceStatus).toBe('PARTIALLY PAID');

      // Missing invoice still gets a row with Unknown customer and null status
      expect(rows[4]).toEqual({
        id: 'P-ORPHAN',
        date: '2026-10-25',
        method: 'Other',
        amount: 250,
        invoiceId: 'INV-999',
        invoiceLabel: 'INV-0999',
        customerName: 'Unknown',
        invoiceStatus: null,
      });
    });
  });

  describe('filterTransactions', () => {
    const sampleRows = [
      {
        id: 'PAY-1',
        invoiceId: 'INV-1',
        invoiceLabel: 'INV-0001',
        customerName: 'Acme Builders',
        method: 'Cash',
        invoiceStatus: 'PAID',
        date: '2026-11-01',
        amount: 500,
      },
      {
        id: 'PAY-2',
        invoiceId: 'INV-2',
        invoiceLabel: 'INV-0002',
        customerName: 'Beta Traders',
        method: 'Cheque',
        invoiceStatus: 'PARTIALLY PAID',
        date: '2026-11-10',
        amount: 200,
      },
      {
        id: 'PAY-3',
        invoiceId: 'INV-3',
        invoiceLabel: 'INV-0003',
        customerName: 'Gamma Infra',
        method: 'upi',
        invoiceStatus: 'OVERDUE',
        date: '2026-11-20',
        amount: 800,
      },
      {
        id: 'PAY-4',
        invoiceId: 'INV-999',
        invoiceLabel: 'INV-0999',
        customerName: 'Unknown',
        method: 'Bank Transfer',
        invoiceStatus: null,
        date: 'bad-date',
        amount: 100,
      },
    ];

    test('filters by search across id, invoice id/label, and customer name', () => {
      expect(filterTransactions(sampleRows, { search: '  beta ' }).map((r) => r.id)).toEqual(['PAY-2']);
      expect(filterTransactions(sampleRows, { search: 'inv-0003' }).map((r) => r.id)).toEqual(['PAY-3']);
      expect(filterTransactions(sampleRows, { search: 'PAY-1' }).map((r) => r.id)).toEqual(['PAY-1']);
    });

    test('filters by method case-insensitively and buckets unknown methods under Other', () => {
      expect(filterTransactions(sampleRows, { method: 'UPI' }).map((r) => r.id)).toEqual(['PAY-3']);
      expect(filterTransactions(sampleRows, { method: 'Other' }).map((r) => r.id)).toEqual(['PAY-2']);
      expect(filterTransactions(sampleRows, { method: 'Bank Transfer' }).map((r) => r.id)).toEqual(['PAY-4']);
      expect(filterTransactions(sampleRows, { method: 'All' })).toHaveLength(4);
    });

    test('filters by status and inclusive local date bounds', () => {
      expect(filterTransactions(sampleRows, { status: 'PAID' }).map((r) => r.id)).toEqual(['PAY-1']);
      expect(
        filterTransactions(sampleRows, { from: '2026-11-01', to: '2026-11-10' }).map((r) => r.id)
      ).toEqual(['PAY-1', 'PAY-2']);
      expect(filterTransactions(sampleRows, { from: '2026-11-10', to: '' }).map((r) => r.id)).toEqual([
        'PAY-2',
        'PAY-3',
      ]);
      expect(filterTransactions(sampleRows, { from: '', to: '2026-11-10' }).map((r) => r.id)).toEqual([
        'PAY-1',
        'PAY-2',
      ]);
    });
  });

  describe('sortTransactions', () => {
    test('defaults to newest date first, sorts invalid dates last in both directions, and sorts amount/customer stably', () => {
      const rows = [
        { id: '1', date: '2026-01-05', amount: 200, customerName: 'Beta' },
        { id: '2', date: 'not-a-date', amount: 900, customerName: 'Alpha' },
        { id: '3', date: '2026-03-10', amount: 100, customerName: 'alpha' },
        { id: '4', date: '', amount: 50, customerName: 'Charlie' },
        { id: '5', date: '2026-02-01', amount: 200, customerName: 'Delta' },
      ];

      // Default newest first, invalid dates at the end
      expect(sortTransactions(rows).map((r) => r.id)).toEqual(['3', '5', '1', '2', '4']);
      // Date ascending still puts invalid dates last
      expect(sortTransactions(rows, { key: 'date', dir: 'asc' }).map((r) => r.id)).toEqual([
        '1',
        '5',
        '3',
        '2',
        '4',
      ]);
      // Amount stable tie-breaking preserves original relative order for 200 ('1' before '5')
      expect(sortTransactions(rows, { key: 'amount', dir: 'asc' }).map((r) => r.id)).toEqual([
        '4',
        '3',
        '1',
        '5',
        '2',
      ]);
      // Customer case-insensitive alphabetical
      expect(sortTransactions(rows, { key: 'customer', dir: 'asc' }).map((r) => r.id)).toEqual([
        '2',
        '3',
        '1',
        '4',
        '5',
      ]);
    });
  });

  describe('paginate', () => {
    test('clamps page bounds and returns accurate from/to counts', () => {
      const items = Array.from({ length: 23 }, (_, i) => ({ id: i + 1 }));

      expect(paginate(items, 0, 10)).toMatchObject({ page: 1, pageCount: 3, total: 23, from: 1, to: 10 });
      expect(paginate(items, 2, 10)).toMatchObject({ page: 2, pageCount: 3, total: 23, from: 11, to: 20 });
      expect(paginate(items, 99, 10)).toMatchObject({ page: 3, pageCount: 3, total: 23, from: 21, to: 23 });
      expect(paginate(items, 99, 10).items).toHaveLength(3);

      expect(paginate([], 3, 10)).toEqual({
        items: [],
        page: 1,
        pageCount: 1,
        total: 0,
        from: 0,
        to: 0,
      });
    });
  });

  describe('buildOutstanding & groupOutstandingByCustomer', () => {
    test('excludes PAID and DRAFT (any case), avoids timezone bugs, sorts overdue first then nearest due date', () => {
      const invoices = [
        { id: 'INV-1', customerId: 'C-1', dueDate: '2026-12-10', total: 1000, status: 'PENDING' }, // due today (dueInDays: 0)
        { id: 'INV-2', customerId: 'C-1', dueDate: '2026-12-05', total: 600, status: 'PENDING' }, // 5 days overdue
        { id: 'INV-3', customerId: 'Beta Traders', dueDate: '2026-12-01', total: 900, status: 'PENDING' }, // 9 days overdue
        { id: 'INV-4', customerId: '  beta traders ', dueDate: '2026-12-20', total: 400.3, status: 'PENDING' }, // 0.1 paid -> 400.2 due in 10d
        { id: 'INV-DRAFT', customerId: 'C-1', dueDate: '2026-11-01', total: 5000, status: 'Draft' },
        { id: 'INV-FULL', customerId: 'C-1', dueDate: '2026-12-01', total: 300, status: 'PENDING' },
      ];
      const payments = [
        { id: 'P-1', invoiceId: 'INV-FULL', amount: 300, date: '2026-12-01' },
        { id: 'P-2', invoiceId: 'INV-4', amount: 0.1, date: '2026-12-02' },
      ];

      const rows = buildOutstanding(invoices, payments, CUSTOMERS, '2026-12-10');
      expect(rows.map((r) => r.invoiceId)).toEqual(['INV-3', 'INV-2', 'INV-1', 'INV-4']);

      expect(rows[0]).toMatchObject({
        invoiceId: 'INV-3',
        customerName: 'Beta Traders',
        status: 'OVERDUE',
        daysOverdue: 9,
        dueInDays: null,
        remaining: 900,
      });
      expect(rows[2]).toMatchObject({
        invoiceId: 'INV-1',
        status: 'PENDING',
        daysOverdue: 0,
        dueInDays: 0,
      });
      expect(rows[3]).toMatchObject({
        invoiceId: 'INV-4',
        customerName: 'Beta Traders',
        status: 'PARTIALLY PAID',
        remaining: 400.2,
        dueInDays: 10,
      });

      const grouped = groupOutstandingByCustomer(rows);
      expect(grouped).toEqual([
        {
          customerName: 'Acme Builders',
          invoiceCount: 2,
          totalOutstanding: 1600,
          overdueAmount: 600,
          oldestDueDate: '2026-12-05',
        },
        {
          customerName: 'Beta Traders',
          invoiceCount: 2,
          totalOutstanding: 1300.2,
          overdueAmount: 900,
          oldestDueDate: '2026-12-01',
        },
      ]);
    });
  });

  describe('getPaymentAnalytics', () => {
    test('computes Jan->Dec boundaries, changePercent, paise totals, collectionRate, and averageDaysToPay', () => {
      const invoices = [
        { id: 'INV-1', date: '2025-12-01', total: 1000, status: 'PAID' },
        { id: 'INV-2', date: '2026-01-01', total: 1000, status: 'PARTIALLY PAID' },
        { id: 'INV-DRAFT', date: '2026-01-02', total: 5000, status: 'DRAFT' },
      ];
      const payments = [
        { id: 'P-1', invoiceId: 'INV-1', date: '2025-12-11', amount: 800 }, // last month (Dec 2025), 10 days
        { id: 'P-2', invoiceId: 'INV-2', date: '2026-01-06', amount: 600 }, // this month (Jan 2026), 5 days
        { id: 'P-3', invoiceId: 'INV-MISSING', date: '2026-01-09', amount: 400 }, // this month, missing invoice excluded from daysToPay
      ];

      const analytics = getPaymentAnalytics(payments, invoices, '2026-01-15');
      expect(analytics).toEqual({
        collectedThisMonth: 1000,
        collectedLastMonth: 800,
        changePercent: 25,
        averagePayment: 600,
        paymentCount: 3,
        totalBilled: 2000,
        totalCollected: 1800,
        collectionRate: 90,
        averageDaysToPay: 7.5,
      });
    });

    test('returns null changePercent when last month is 0 and null averageDaysToPay with no valid date pairs', () => {
      const analytics = getPaymentAnalytics(
        [{ id: 'P-1', invoiceId: 'INV-X', date: '2026-05-10', amount: 250 }],
        [{ id: 'INV-X', date: 'invalid-date', total: 500, status: 'PENDING' }],
        '2026-05-20'
      );
      expect(analytics.collectedLastMonth).toBe(0);
      expect(analytics.changePercent).toBeNull();
      expect(analytics.averageDaysToPay).toBeNull();
      expect(analytics.collectionRate).toBe(50);

      const emptyAnalytics = getPaymentAnalytics([], [], '2026-05-20');
      expect(emptyAnalytics).toEqual({
        collectedThisMonth: 0,
        collectedLastMonth: 0,
        changePercent: null,
        averagePayment: 0,
        paymentCount: 0,
        totalBilled: 0,
        totalCollected: 0,
        collectionRate: 0,
        averageDaysToPay: null,
      });
    });
  });
});
