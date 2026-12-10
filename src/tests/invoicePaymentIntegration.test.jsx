import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider } from '../context/AppContext';
import { ToastProvider } from '../context/ToastContext';
import PaymentForm from '../components/payment/PaymentForm';
import PaymentHistory from '../components/payment/PaymentHistory';
import DashboardPage from '../pages/DashboardPage';
import { KEYS, getInvoices, getPayments } from '../services/storage';

describe('Integration: Invoice to Payment Reconciliation Workflow', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      KEYS.customers,
      JSON.stringify([{ id: 501, name: 'Urban Core Spaces', email: 'pay@urbancore.in', phone: '9876678901' }])
    );
    localStorage.setItem(
      KEYS.invoices,
      JSON.stringify([
        {
          id: 'INV-2001',
          customerId: 501,
          customerName: 'Urban Core Spaces',
          date: '2026-10-01',
          dueDate: '2099-12-31',
          subtotal: 10000,
          tax: 0,
          discount: 0,
          total: 10000,
          status: 'PENDING',
        },
      ])
    );
    localStorage.setItem(KEYS.payments, JSON.stringify([]));
  });

  test('records partial and full payments against an invoice and updates Dashboard totals & invoice status', async () => {
    const user = userEvent.setup();

    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <AppProvider>
            <DashboardPage profile={{ name: 'BuildCraft Infra' }} />
            <PaymentForm />
          </AppProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const revenueCard = screen.getByText('Total Revenue').closest('.dashboard-card');
    const pendingCard = screen.getByText('Pending Payments').closest('.dashboard-card');

    // Initial state on Dashboard: ₹0 received, ₹10000 pending, PENDING status
    expect(within(revenueCard).getByText('₹0.00')).toBeInTheDocument();
    expect(within(pendingCard).getByText('₹10000.00')).toBeInTheDocument();
    expect(screen.getByText('PENDING')).toBeInTheDocument();

    const formEl = container.querySelector('form');
    const invoiceSelect = formEl.querySelector('select');
    const dateInput = formEl.querySelector('input[type="date"]');
    const amountInput = within(formEl).getByPlaceholderText('Enter amount');
    const submitBtn = within(formEl).getByRole('button', { name: /Record Payment/i });

    // Step 1: Selecting invoice autofills remaining balance (10000); test overpayment (> 10000) -> rejected cleanly
    await user.selectOptions(invoiceSelect, 'INV-2001');
    expect(amountInput).toHaveValue(10000);
    await user.type(dateInput, '2026-10-10');
    await user.clear(amountInput);
    await user.type(amountInput, '12000');
    await user.click(submitBtn);
    expect(screen.getByText(/Amount exceeds remaining balance of ₹10000/i)).toBeInTheDocument();

    // Step 2: Record partial payment of ₹4,000
    await user.clear(amountInput);
    await user.type(amountInput, '4000');
    await user.click(submitBtn);

    await waitFor(() => {
      expect(getPayments()).toHaveLength(1);
      expect(getInvoices()[0].status).toBe('PARTIALLY PAID');
    });

    expect(screen.getByText('PARTIALLY PAID')).toBeInTheDocument();
    expect(within(revenueCard).getByText('₹4000.00')).toBeInTheDocument();
    expect(within(pendingCard).getByText('₹6000.00')).toBeInTheDocument();

    // Step 3: Selecting invoice autofills remaining ₹6,000 -> transitions to PAID and 0 pending
    await user.selectOptions(invoiceSelect, 'INV-2001');
    expect(amountInput).toHaveValue(6000);
    await user.type(dateInput, '2026-10-12');
    await user.click(submitBtn);

    await waitFor(() => {
      expect(getPayments()).toHaveLength(2);
      expect(getInvoices()[0].status).toBe('PAID');
    });

    expect(screen.getByText('PAID')).toBeInTheDocument();
    expect(within(revenueCard).getByText('₹10000.00')).toBeInTheDocument();
    expect(within(pendingCard).getByText('₹0.00')).toBeInTheDocument();
  });

  test('PaymentHistory uses full allPayments when computing invoice status for sliced recent transactions', () => {
    const invoice = { id: 'INV-3001', customerId: 501, total: 1000, status: 'PENDING', dueDate: '2099-12-31' };
    const allPayments = [
      { id: 'PAY-1', invoiceId: 'INV-3001', amount: 400, method: 'Cash', date: '2026-10-01' },
      { id: 'PAY-2', invoiceId: 'INV-3001', amount: 600, method: 'UPI', date: '2026-10-05' },
    ];

    render(
      <PaymentHistory
        payments={[allPayments[1]]}
        allPayments={allPayments}
        invoices={[invoice]}
        customers={[{ id: 501, name: 'Urban Core Spaces' }]}
      />
    );

    expect(screen.getByText('PAID')).toBeInTheDocument();
  });
});
