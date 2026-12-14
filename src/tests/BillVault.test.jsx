import { Component, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import ErrorBoundary from '../components/common/ErrorBoundary';
import PaymentForm from '../components/payment/PaymentForm';
import { useApp } from '../context/AppContext';
import AuthPage from '../pages/AuthPage';
import CustomersPage from '../pages/CustomersPage';
import InvoicePreviewPage from '../pages/InvoicePreviewPage';
import CreateInvoice from '../pages/Invoices/CreateInvoice';
import LandingPage from '../pages/LandingPage';
import PayLinkPage from '../pages/PayLinkPage';
import Payments from '../pages/Payments/Payments';
import ReportsPage from '../pages/ReportsPage';
import { getCustomers, getInvoices, getPayments } from '../services/storage';
import { store } from '../store';
import { addCustomer, setCustomers } from '../store/slices/customerSlice';
import {
  addProduct,
  deleteProduct,
  setProducts,
  updateProduct,
} from '../store/slices/productSlice';
import {
  calculateInvoiceTotals,
  normalizeNumericInput,
  roundCurrency,
} from '../utils/invoiceUtils';
import {
  calculatePaymentStatus,
  calculateRemaining,
  reconcileInvoices,
} from '../utils/paymentUtils';
import { renderWithProviders, seedStorage, userEvent } from './testUtils';

// Give Recharts fixed dimensions so charts render cleanly in JSDOM
jest.mock('recharts', () => {
  const actual = jest.requireActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div style={{ width: 640, height: 280 }}>{children}</div>
    ),
  };
});

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('BillVault Full Test Suite', () => {
  beforeEach(async () => {
    localStorage.clear();
    act(() => {
      store.dispatch(setProducts([]));
      store.dispatch(setCustomers([]));
    });
    await flushMicrotasks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ── Group A — Core Utilities, Redux State & CRM UI (5 Tests) ───────────
  describe('Group A — Core Utilities, Redux State & CRM UI', () => {
    test('calculates invoice subtotal, GST tax, and discount accurately in paise', () => {
      expect(roundCurrency(0.1 + 0.2)).toBe(0.3);

      const items = [
        { id: 1, description: 'Cement Bags', quantity: 2, price: 500 },
        { id: 2, description: 'PVC Pipe', quantity: 1, price: 250.25 },
      ];
      const totals = calculateInvoiceTotals(items, 18, 50.5);

      expect(totals.subtotal).toBe(1250.25);
      expect(totals.taxRate).toBe(18);
      expect(totals.taxAmount).toBe(225.05);
      expect(totals.discountAmount).toBe(50.5);
      expect(totals.total).toBe(1424.8);
    });

    test('strips leading zeros in numeric inputs while preserving decimals', () => {
      expect(normalizeNumericInput('')).toBe('');
      expect(normalizeNumericInput('0')).toBe('0');
      expect(normalizeNumericInput('052')).toBe('52');
      expect(normalizeNumericInput('00')).toBe('0');
      expect(normalizeNumericInput('0.5')).toBe('0.5');
      expect(normalizeNumericInput('00.25')).toBe('0.25');
      expect(normalizeNumericInput('-05')).toBe('-5');
    });

    test('manages product CRUD operations in Redux productSlice', async () => {
      act(() => {
        store.dispatch(
          addProduct({
            sku: 'SKU-101',
            name: 'Steel Rod',
            type: 'Product',
            price: 650,
            gst: 18,
            stock: 25,
          })
        );
      });
      expect(store.getState().products.list).toHaveLength(1);
      expect(store.getState().products.list[0]).toMatchObject({
        id: 'SKU-101',
        name: 'Steel Rod',
        price: 650,
      });

      act(() => {
        store.dispatch(
          updateProduct({ id: 'SKU-101', data: { price: 700, stock: 20 } })
        );
      });
      expect(store.getState().products.list[0]).toMatchObject({
        price: 700,
        stock: 20,
      });

      act(() => {
        store.dispatch(deleteProduct('SKU-101'));
      });
      await flushMicrotasks();

      expect(store.getState().products.list).toEqual([]);
    });

    test('syncs Redux customerSlice updates to AppContext read-only mirror', async () => {
      let contextSnapshot = null;

      function CustomerMirror() {
        const ctx = useApp();
        contextSnapshot = ctx;
        return (
          <ul>
            {ctx.customers.map((c) => (
              <li key={c.id}>{c.name}</li>
            ))}
          </ul>
        );
      }

      renderWithProviders(<CustomerMirror />);
      expect(contextSnapshot.addCustomer).toBeUndefined();

      act(() => {
        store.dispatch(
          addCustomer({
            id: 'CUST-1',
            name: 'Apex Traders',
            phone: '9876543210',
          })
        );
      });
      await flushMicrotasks();

      expect(screen.getByText('Apex Traders')).toBeInTheDocument();
      expect(getCustomers()).toHaveLength(1);
      expect(getCustomers()[0].id).toBe('CUST-1');
    });

    test('renders LandingPage hero section and footer copyright', () => {
      renderWithProviders(<LandingPage />, { route: '/' });

      expect(
        screen.getByRole('heading', {
          name: 'Every Bill. Every Payment. One Smart Vault.',
        })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Get Started/i })
      ).toBeInTheDocument();

      const year = new Date().getFullYear();
      expect(
        screen.getByText(`© ${year} BillVault. All rights reserved.`)
      ).toBeInTheDocument();
    });
  });

  // ── Group B — Invoicing, Customer Stats & Analytics UI (5 Tests) ───────
  describe('Group B — Invoicing, Customer Stats & Analytics UI', () => {
    test('allows typing clean numbers in CreateInvoice without stuck leading zero', async () => {
      const user = userEvent.setup();
      const customers = [{ id: 'C-1', name: 'Acme Corp' }];
      seedStorage({ customers, invoices: [], products: [] });

      renderWithProviders(
        <Routes>
          <Route
            path="/invoices/new"
            element={<CreateInvoice customers={customers} />}
          />
        </Routes>,
        { route: '/invoices/new' }
      );
      await flushMicrotasks();

      const priceInput = screen.getByLabelText('Price');
      const taxInput = screen.getByLabelText('Tax (%)');
      const discountInput = screen.getByLabelText('Discount (₹)');

      expect(priceInput.value).toBe('');
      expect(taxInput.value).toBe('');
      expect(discountInput.value).toBe('');

      await user.type(priceInput, '052');
      await user.type(taxInput, '018');
      await user.type(discountInput, '025');

      expect(priceInput.value).toBe('52');
      expect(taxInput.value).toBe('18');
      expect(discountInput.value).toBe('25');

      await user.type(priceInput, '{Backspace}{Backspace}');
      expect(priceInput.value).toBe('');
    });

    test('calculates Settled Clients count accurately on CustomersPage', async () => {
      const customers = [
        { id: 'C-1', name: 'Paid Infra' },
        { id: 'C-2', name: 'Pending Builders' },
        { id: 'C-3', name: 'Partial Steels' },
      ];
      const invoices = [
        {
          id: 'INV-0001',
          customerId: 'C-1',
          total: 1000,
          dueDate: '2099-12-31',
          status: 'PENDING',
        },
        {
          id: 'INV-0002',
          customerId: 'C-2',
          total: 500,
          dueDate: '2099-12-31',
          status: 'PENDING',
        },
        {
          id: 'INV-0003',
          customerId: 'C-3',
          total: 1000,
          dueDate: '2099-12-31',
          status: 'PENDING',
        },
      ];
      const payments = [
        { id: 'P-1', invoiceId: 'INV-0001', amount: 1000, date: '2026-12-01' },
        { id: 'P-2', invoiceId: 'INV-0003', amount: 400, date: '2026-12-02' },
      ];
      seedStorage({ customers, invoices, payments });

      renderWithProviders(
        <CustomersPage
          customers={customers}
          onAdd={jest.fn()}
          onUpdate={jest.fn()}
          onDelete={jest.fn()}
        />,
        { route: '/customers' }
      );
      await flushMicrotasks();

      const settledCard = screen
        .getByText('Settled Clients')
        .closest('.product-stat-card');
      const receivablesCard = screen
        .getByText('Total Receivables')
        .closest('.product-stat-card');
      const totalCard = screen
        .getByText('Total Customers')
        .closest('.product-stat-card');

      expect(within(totalCard).getByText('3')).toBeInTheDocument();
      expect(within(receivablesCard).getByText('₹1,100')).toBeInTheDocument();
      expect(within(settledCard).getByText('1')).toBeInTheDocument();
    });

    test('renders InvoicePreviewPage with line items and remaining balance due', async () => {
      seedStorage({
        business: {
          name: 'Apex Builders',
          upiId: 'apex@okaxis',
          phone: '9876543210',
        },
        customers: [{ id: 'C-1', name: 'Kiran Infra' }],
        invoices: [
          {
            id: 'INV-0001',
            customerId: 'C-1',
            date: '2026-12-01',
            dueDate: '2026-12-20',
            subtotal: 1500,
            tax: 0,
            discount: 0,
            total: 1500,
            status: 'PARTIALLY PAID',
            items: [
              { id: 1, name: 'Portland Cement', quantity: 3, price: 500, amount: 1500 },
            ],
          },
        ],
        payments: [
          {
            id: 'PAY-1',
            invoiceId: 'INV-0001',
            amount: 500,
            method: 'UPI',
            date: '2026-12-02',
          },
        ],
      });

      renderWithProviders(<InvoicePreviewPage />, {
        route: '/invoice-preview?invoiceId=INV-0001',
      });
      await flushMicrotasks();

      expect(screen.getByText('Invoice #INV-0001')).toBeInTheDocument();
      expect(screen.getByText('Portland Cement')).toBeInTheDocument();
      expect(screen.getByText('Paid')).toBeInTheDocument();
      expect(screen.getByText('₹500.00')).toBeInTheDocument();
      expect(screen.getByText('Balance Due')).toBeInTheDocument();
      expect(screen.getByText('₹1000.00')).toBeInTheDocument();
    });

    test('renders ReportsPage financial summary without errors', async () => {
      seedStorage({
        customers: [
          { id: 'C-1', name: 'Skyline Heights' },
          { id: 'C-2', name: 'Prestige Towers' },
        ],
        invoices: [
          {
            id: 'INV-0001',
            customerId: 'C-1',
            date: '2026-10-10',
            dueDate: '2099-12-31',
            total: 10000,
            status: 'PAID',
          },
          {
            id: 'INV-0002',
            customerId: 'C-2',
            date: '2026-11-12',
            dueDate: '2020-01-01',
            total: 15000,
            status: 'OVERDUE',
          },
        ],
        payments: [
          {
            id: 'PAY-1',
            invoiceId: 'INV-0001',
            amount: 10000,
            method: 'UPI',
            date: '2026-10-12',
          },
        ],
      });

      renderWithProviders(<ReportsPage />, { route: '/reports' });
      await flushMicrotasks();

      expect(
        screen.getByRole('heading', { name: /Reports & Analytics/i })
      ).toBeInTheDocument();

      const billedCard = screen
        .getByText('Total Billed')
        .closest('.reports-kpi-card');
      const receivedCard = screen
        .getByText('Total Received')
        .closest('.reports-kpi-card');
      const outstandingCard = screen
        .getByText('Outstanding Balance')
        .closest('.reports-kpi-card');

      expect(within(billedCard).getByText('₹25,000')).toBeInTheDocument();
      expect(within(receivedCard).getByText('₹10,000')).toBeInTheDocument();
      expect(within(outstandingCard).getByText('₹15,000')).toBeInTheDocument();
    });

    test('renders AuthPage sign-in form without developer mode badge', async () => {
      renderWithProviders(<AuthPage />, { route: '/auth' });
      await flushMicrotasks();

      expect(
        screen.getByRole('heading', { name: /Sign In to BillVault/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Sign In to Workspace/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Continue with Demo Workspace/i })
      ).toBeInTheDocument();
      expect(screen.queryByText(/local demo mode/i)).toBeNull();
    });
  });

  // ── Group C — Payments, UPI QR, Public /pay Route & Fault Tolerance (5 Tests)
  describe('Group C — Payments, UPI QR, Public /pay Route & Fault Tolerance', () => {
    test('preselects clicked invoice and autofills remaining balance from URL query param', async () => {
      seedStorage({
        customers: [{ id: 'C-1', name: 'Acme Builders' }],
        invoices: [
          {
            id: 'INV-0001',
            customerId: 'C-1',
            total: 1500,
            dueDate: '2099-12-31',
            status: 'PENDING',
          },
          {
            id: 'INV-0002',
            customerId: 'C-1',
            total: 800,
            dueDate: '2099-12-31',
            status: 'PARTIALLY PAID',
          },
        ],
        payments: [
          {
            id: 'PAY-1',
            invoiceId: 'INV-0002',
            amount: 200,
            method: 'Cash',
            date: '2026-12-01',
          },
        ],
      });

      renderWithProviders(<Payments />, {
        route: '/payments?invoiceId=INV-0002',
      });
      await flushMicrotasks();

      expect(screen.getAllByRole('combobox')[0]).toHaveValue('INV-0002');
      expect(screen.getByPlaceholderText('Enter amount')).toHaveValue(600);
    });

    test('blocks overpayment when entered amount exceeds remaining invoice balance', async () => {
      const user = userEvent.setup();
      seedStorage({
        customers: [{ id: 'C-1', name: 'Acme Builders' }],
        invoices: [
          {
            id: 'INV-0001',
            customerId: 'C-1',
            total: 1000,
            dueDate: '2099-12-31',
            status: 'PARTIALLY PAID',
          },
        ],
        payments: [
          {
            id: 'PAY-1',
            invoiceId: 'INV-0001',
            amount: 200,
            method: 'Cash',
            date: '2026-12-01',
          },
        ],
      });

      const { container } = renderWithProviders(<PaymentForm />, {
        route: '/payments?invoiceId=INV-0001',
      });
      await flushMicrotasks();

      const amountInput = screen.getByPlaceholderText('Enter amount');
      await user.clear(amountInput);
      await user.type(amountInput, '900');

      const dateInput = container.querySelector('input[type="date"]');
      fireEvent.change(dateInput, { target: { value: '2026-12-10' } });

      await user.click(screen.getByRole('button', { name: 'Record Payment' }));

      expect(
        screen.getByText('Amount exceeds remaining balance of ₹800.')
      ).toBeInTheDocument();
      expect(getPayments()).toHaveLength(1);
    });

    test('reconciles partial payment and updates remaining balance accurately', async () => {
      const user = userEvent.setup();
      const baseInvoice = {
        id: 'INV-0001',
        customerId: 'C-1',
        total: 1000,
        dueDate: '2099-12-31',
        status: 'PENDING',
      };

      expect(calculateRemaining(1000, 400)).toBe(600);
      expect(calculatePaymentStatus(baseInvoice, 400)).toBe('PARTIALLY PAID');
      expect(
        reconcileInvoices([baseInvoice], [{ id: 'P-1', invoiceId: 'INV-0001', amount: 400 }])
      ).toEqual([{ id: 'INV-0001', status: 'PARTIALLY PAID' }]);

      seedStorage({
        customers: [{ id: 'C-1', name: 'Acme Builders' }],
        invoices: [baseInvoice],
        payments: [],
      });

      const { container } = renderWithProviders(<PaymentForm />, {
        route: '/payments?invoiceId=INV-0001',
      });
      await flushMicrotasks();

      const amountInput = screen.getByPlaceholderText('Enter amount');
      await user.clear(amountInput);
      await user.type(amountInput, '400');

      const dateInput = container.querySelector('input[type="date"]');
      fireEvent.change(dateInput, { target: { value: '2026-12-10' } });

      await user.click(screen.getByRole('button', { name: 'Record Payment' }));
      await flushMicrotasks();

      expect(await screen.findByText('Payment recorded')).toBeInTheDocument();
      await waitFor(() => {
        expect(getInvoices()[0].status).toBe('PARTIALLY PAID');
      });
    });

    test('renders standalone public PayLinkPage from URL query params without login', () => {
      renderWithProviders(<PayLinkPage />, {
        route: '/pay?pa=merchant@upi&pn=Store&am=500&tn=INV-01',
      });

      expect(screen.getByRole('heading', { name: 'Store' })).toBeInTheDocument();
      expect(screen.getByText('INV-01')).toBeInTheDocument();
      expect(screen.getByText('₹500.00')).toBeInTheDocument();
      expect(screen.getByText('merchant@upi')).toBeInTheDocument();

      const payLink = screen.getByRole('link', {
        name: /Pay ₹500\.00 with UPI app/i,
      });
      expect(payLink.getAttribute('href')).toContain('pa=merchant%40upi');
      expect(payLink.getAttribute('href')).toContain('am=500.00');
    });

    test('catches component crashes in ErrorBoundary and resets when resetKey changes', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const user = userEvent.setup();

      class Bomb extends Component {
        render() {
          if (this.props.shouldThrow) {
            throw new Error('Boom');
          }
          return <div>Recovered Content</div>;
        }
      }

      function Harness() {
        const [crash, setCrash] = useState(true);
        const [routeKey, setRouteKey] = useState('/route-a');

        return (
          <div>
            <button
              type="button"
              onClick={() => {
                setCrash(false);
                setRouteKey('/route-b');
              }}
            >
              Navigate Away
            </button>
            <ErrorBoundary resetKey={routeKey}>
              <Bomb shouldThrow={crash} />
            </ErrorBoundary>
          </div>
        );
      }

      renderWithProviders(<Harness />);
      expect(screen.getByText('Something went wrong')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Navigate Away' }));
      expect(screen.getByText('Recovered Content')).toBeInTheDocument();
      expect(screen.queryByText('Something went wrong')).toBeNull();
    });
  });
});
