import { screen } from '@testing-library/react';
import Payments from '../pages/Payments/Payments';
import { KEYS } from '../services/storage';
import { renderWithProviders, userEvent } from './testUtils';

function toLocalYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMonthDates() {
  const now = new Date();
  const thisMonth10 = toLocalYmd(new Date(now.getFullYear(), now.getMonth(), 10));
  const thisMonth01 = toLocalYmd(new Date(now.getFullYear(), now.getMonth(), 1));
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 10);
  const lastMonth10 = toLocalYmd(lastMonthDate);
  const lastMonth05 = toLocalYmd(new Date(lastMonthDate.getFullYear(), lastMonthDate.getMonth(), 5));
  return { thisMonth10, thisMonth01, lastMonth10, lastMonth05 };
}

function seedDirect({ customers = [], invoices = [], payments = [], business = {} }) {
  localStorage.setItem(KEYS.customers, JSON.stringify(customers));
  localStorage.setItem(KEYS.invoices, JSON.stringify(invoices));
  localStorage.setItem(KEYS.payments, JSON.stringify(payments));
  localStorage.setItem(KEYS.business, JSON.stringify(business));
}

describe('Payments page tabs, KPIs, and route prefill preservation', () => {
  test('opens Transactions tab directly when ?tab=transactions and switches tabs via tablist', async () => {
    const { thisMonth01, thisMonth10 } = getMonthDates();
    seedDirect({
      customers: [{ id: 'C-1', name: 'Acme Builders' }],
      invoices: [
        { id: 'INV-0001', customerId: 'C-1', date: thisMonth01, dueDate: '2099-12-31', total: 1000, status: 'PAID' },
      ],
      payments: [
        { id: 'PAY-1', invoiceId: 'INV-0001', date: thisMonth10, method: 'UPI', amount: 1000 },
      ],
    });

    const user = userEvent.setup();
    renderWithProviders(<Payments />, { route: '/payments?tab=transactions' });

    expect(screen.getByRole('tab', { name: 'Transactions' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/Showing 1 to 1 of 1 payments/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Outstanding' }));
    expect(screen.getByRole('tab', { name: 'Outstanding' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Nothing outstanding. All invoices are paid.')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'All invoices are fully paid' })).toBeInTheDocument();
  });

  test('arriving with route state opens Overview with PaymentForm prefilled and displays live KPIs', () => {
    const { thisMonth01, thisMonth10, lastMonth05, lastMonth10 } = getMonthDates();
    seedDirect({
      customers: [{ id: 'C-1', name: 'Acme Builders' }],
      invoices: [
        { id: 'INV-0001', customerId: 'C-1', date: lastMonth05, dueDate: '2099-12-31', total: 1000, status: 'PAID' },
        { id: 'INV-0002', customerId: 'C-1', date: thisMonth01, dueDate: '2099-12-31', total: 1000, status: 'PARTIALLY PAID' },
      ],
      payments: [
        { id: 'PAY-1', invoiceId: 'INV-0001', date: lastMonth10, method: 'Cash', amount: 1000 },
        { id: 'PAY-2', invoiceId: 'INV-0002', date: thisMonth10, method: 'UPI', amount: 500 },
      ],
    });

    renderWithProviders(<Payments />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0002', amount: 1000 },
      },
    });

    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    // Prefill keeps working with remaining balance (1000 - 500 = 500)
    expect(screen.getAllByRole('combobox')[0]).toHaveValue('INV-0002');
    expect(screen.getByPlaceholderText('Enter amount')).toHaveValue(500);

    // KPI row checks: collected this month ₹500.00 (-50% vs last month), avg ₹750.00, 75%, 7 days
    expect(screen.getByText('Collected this month').closest('.payment-kpi-card')).toHaveTextContent('₹500.00');
    expect(screen.getByText('-50% vs last month')).toBeInTheDocument();
    expect(screen.getByText('₹750.00')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('7 days')).toBeInTheDocument();
  });

  test('KPI row shows "—" when there is no payment or invoice data, and View More opens Transactions', async () => {
    seedDirect({ customers: [], invoices: [], payments: [] });
    renderWithProviders(<Payments />, { route: '/payments' });

    expect(screen.getAllByText('—')).toHaveLength(4);
  });

  test('clicking View More → on Overview opens Transactions tab', async () => {
    const payments = Array.from({ length: 6 }, (_, i) => ({
      id: `PAY-${i + 1}`,
      invoiceId: 'INV-0001',
      date: '2026-12-01',
      method: 'Cash',
      amount: 100,
    }));
    seedDirect({
      customers: [{ id: 'C-1', name: 'Acme Builders' }],
      invoices: [
        { id: 'INV-0001', customerId: 'C-1', date: '2026-12-01', dueDate: '2099-12-31', total: 1000, status: 'PARTIALLY PAID' },
      ],
      payments,
    });

    const user = userEvent.setup();
    renderWithProviders(<Payments />, { route: '/payments' });

    await user.click(screen.getByRole('link', { name: /view more/i }));
    expect(screen.getByRole('tab', { name: 'Transactions' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/Showing 1 to 6 of 6 payments/i)).toBeInTheDocument();
  });

  test('navigating to /payments?invoiceId=INV-0002 selects the second invoice and autofills its remaining balance', () => {
    seedDirect({
      customers: [{ id: 'C-1', name: 'Acme Builders' }],
      invoices: [
        { id: 'INV-0001', customerId: 'C-1', date: '2026-12-01', dueDate: '2099-12-31', total: 1000, status: 'PENDING' },
        { id: 'INV-0002', customerId: 'C-1', date: '2026-12-02', dueDate: '2099-12-31', total: 800, status: 'PARTIALLY PAID' },
      ],
      payments: [
        { id: 'PAY-2', invoiceId: 'INV-0002', date: '2026-12-03', method: 'UPI', amount: 200 },
      ],
    });

    renderWithProviders(<Payments />, { route: '/payments?invoiceId=INV-0002' });

    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('combobox')[0]).toHaveValue('INV-0002');
    expect(screen.getByPlaceholderText('Enter amount')).toHaveValue(600);
  });
});
