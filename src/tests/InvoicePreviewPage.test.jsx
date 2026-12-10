import { screen, act } from '@testing-library/react';
import InvoicePreviewPage from '../pages/InvoicePreviewPage';
import { renderWithProviders, seedStorage, userEvent } from './testUtils';

const BUSINESS = {
  name: 'Apex Builders',
  email: 'billing@apexbuilders.in',
  phone: '9876543210',
  address: 'Plot 12, Industrial Area',
  gstin: '03AABCA1234F1Z5',
  upiId: 'apex@okaxis',
};

const CUSTOMERS = [
  {
    id: 'C-1',
    name: 'Kiran Infra',
    email: 'kiran@infra.example',
    phone: '9811122233',
    address: 'Sector 22, Chandigarh',
  },
];

const INVOICE_ONE = {
  id: 'INV-0001',
  customerId: 'C-1',
  date: '2026-12-01',
  dueDate: '2026-12-20',
  subtotal: 1000,
  tax: 18,
  discount: 80,
  total: 1100,
  status: 'PENDING',
  items: [
    { id: 1, name: 'Cement Bags', quantity: 2, price: 500, amount: 1000 },
  ],
};

const INVOICE_TYPED = {
  id: 'INV-0002',
  customerId: 'Surya Traders',
  customerPhone: '9876501234',
  customerEmail: 'accounts@surya.example',
  customerAddress: 'Shop 4, Main Market',
  date: '2026-12-05',
  dueDate: '2026-12-25',
  subtotal: 2000,
  tax: 0,
  discount: 0,
  total: 2000,
  status: 'PARTIALLY PAID',
  items: [
    { id: 2, name: 'Steel Bars', quantity: 4, price: 500, amount: 2000 },
  ],
};

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('InvoicePreviewPage', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('renders real invoice, resolved customer, partial-payment totals, and QR for remaining balance', async () => {
    seedStorage({
      business: BUSINESS,
      customers: CUSTOMERS,
      invoices: [INVOICE_ONE, INVOICE_TYPED],
      payments: [
        {
          id: 'PAY-1',
          invoiceId: 'INV-0002',
          amount: 800,
          method: 'UPI',
          date: '2026-12-06',
        },
      ],
    });
    await flushMicrotasks();

    jest.useFakeTimers();

    renderWithProviders(<InvoicePreviewPage />, {
      route: '/invoice-preview?invoiceId=INV-0002',
    });

    // Business & invoice metadata
    expect(screen.getByText('Apex Builders')).toBeInTheDocument();
    expect(screen.getByText('Invoice #INV-0002')).toBeInTheDocument();

    // Typed customer resolved via resolveInvoiceCustomer
    expect(screen.getByText('Surya Traders')).toBeInTheDocument();
    expect(screen.getByText('Shop 4, Main Market')).toBeInTheDocument();
    expect(screen.getByText('9876501234')).toBeInTheDocument();
    expect(screen.getByText('accounts@surya.example')).toBeInTheDocument();

    // Line item & summary rows including Paid and Balance Due (2000 - 800 = 1200)
    expect(screen.getByText('Steel Bars')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('₹800.00')).toBeInTheDocument();
    expect(screen.getByText('Balance Due')).toBeInTheDocument();
    expect(screen.getByText('₹1200.00')).toBeInTheDocument();

    // Advance 500ms timer in UpiQrCode and confirm QR encodes remaining 1200.00 & business UPI
    act(() => {
      jest.advanceTimersByTime(600);
    });

    const qrImg = screen.getByAltText(/UPI payment QR code for ₹1200\.00/i);
    expect(qrImg).toBeInTheDocument();
    const upiData = new URL(qrImg.getAttribute('src')).searchParams.get('data');
    expect(upiData).toContain('pa=apex%40okaxis');
    expect(upiData).toContain('pn=Apex%20Builders');
    expect(upiData).toContain('am=1200.00');
    expect(upiData).toContain('tn=Invoice%20INV-0002');
  });

  test('selects invoice via route state and switches invoices via dropdown', async () => {
    seedStorage({
      business: BUSINESS,
      customers: CUSTOMERS,
      invoices: [INVOICE_ONE, INVOICE_TYPED],
      payments: [],
    });
    await flushMicrotasks();

    const user = userEvent.setup();
    renderWithProviders(<InvoicePreviewPage />, {
      route: { pathname: '/invoice-preview', state: { invoiceId: 'INV-0001' } },
    });

    expect(screen.getByText('Invoice #INV-0001')).toBeInTheDocument();
    expect(screen.getByText('Kiran Infra')).toBeInTheDocument();
    expect(screen.getByText('Cement Bags')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/switch invoice/i), 'INV-0002');

    expect(screen.getByText('Invoice #INV-0002')).toBeInTheDocument();
    expect(screen.getByText('Surya Traders')).toBeInTheDocument();
    expect(screen.getByText('Steel Bars')).toBeInTheDocument();
  });

  test('clicking Print / Save as PDF and ?print=1 auto-print both invoke window.print', async () => {
    seedStorage({
      business: BUSINESS,
      customers: CUSTOMERS,
      invoices: [INVOICE_ONE],
      payments: [],
    });
    await flushMicrotasks();

    const printSpy = jest.fn();
    Object.defineProperty(window, 'print', {
      value: printSpy,
      configurable: true,
      writable: true,
    });

    const user = userEvent.setup();
    renderWithProviders(<InvoicePreviewPage />, {
      route: '/invoice-preview?invoiceId=INV-0001&print=1',
    });

    expect(printSpy).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole('button', { name: /print \/ save as pdf/i })
    );
    expect(printSpy).toHaveBeenCalledTimes(2);
  });

  test('auto-print works via location.state.autoPrint and fallback demo renders when invoices are empty', () => {
    const printSpy = jest.fn();
    Object.defineProperty(window, 'print', {
      value: printSpy,
      configurable: true,
      writable: true,
    });

    renderWithProviders(<InvoicePreviewPage />, {
      route: {
        pathname: '/invoice-preview',
        state: { invoiceId: 'INV-0001', autoPrint: true },
      },
    });

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Invoice #INV-0001')).toBeInTheDocument();
    expect(screen.getByText('Skyline Heights Developers')).toBeInTheDocument();
  });
});
