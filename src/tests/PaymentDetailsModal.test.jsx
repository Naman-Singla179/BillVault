import { screen, waitFor, within } from '@testing-library/react';
import TransactionHistory from '../components/payment/TransactionHistory';
import { KEYS } from '../services/storage';
import { renderWithProviders, userEvent } from './testUtils';

function seedDirect({ customers = [], invoices = [], payments = [] }) {
  localStorage.setItem(KEYS.customers, JSON.stringify(customers));
  localStorage.setItem(KEYS.invoices, JSON.stringify(invoices));
  localStorage.setItem(KEYS.payments, JSON.stringify(payments));
}

describe('PaymentDetailsModal & deletion workflow', () => {
  test('opens with full details; cancelling confirm modal deletes nothing; confirming deletes payment, shows toast, and updates invoice status', async () => {
    seedDirect({
      customers: [{ id: 'C-1', name: 'Acme Builders' }],
      invoices: [
        {
          id: 'INV-0001',
          customerId: 'C-1',
          date: '2026-12-01',
          dueDate: '2099-12-31',
          total: 1000,
          status: 'PAID',
        },
      ],
      payments: [
        {
          id: 'PAY-1',
          invoiceId: 'INV-0001',
          date: '2026-12-05',
          method: 'UPI',
          amount: 1000,
        },
      ],
    });

    const user = userEvent.setup();
    renderWithProviders(<TransactionHistory />, { route: '/payments?tab=transactions' });

    await user.click(screen.getByRole('button', { name: 'Details' }));

    const dialog = screen.getByRole('dialog', { name: 'Payment Details' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('₹1000.00', { selector: '.payment-amount-cell' })).toBeInTheDocument();

    // Open confirm modal and cancel
    await user.click(screen.getByRole('button', { name: 'Delete payment' }));
    expect(
      screen.getByText(/Delete this payment\? The invoice balance and status will be recalculated\./i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(JSON.parse(localStorage.getItem(KEYS.payments))).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Payment Details' })).toBeInTheDocument();

    // Confirm delete
    await user.click(screen.getByRole('button', { name: 'Delete payment' }));
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByText('Payment deleted')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(JSON.parse(localStorage.getItem(KEYS.payments))).toHaveLength(0);

    // Async reconcile effect updates INV-0001 status from PAID back to PENDING
    await waitFor(() => {
      const updatedInvoices = JSON.parse(localStorage.getItem(KEYS.invoices));
      expect(updatedInvoices[0].status).toBe('PENDING');
    });
  });

  test('shows "Invoice no longer exists" for orphan payment and still allows deleting it', async () => {
    seedDirect({
      customers: [],
      invoices: [],
      payments: [
        {
          id: 'PAY-ORPHAN',
          invoiceId: 'INV-GONE',
          date: '2026-12-05',
          method: 'Cash',
          amount: 250,
        },
      ],
    });

    const user = userEvent.setup();
    renderWithProviders(<TransactionHistory />, { route: '/payments?tab=transactions' });

    await user.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByText('Invoice no longer exists')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete payment' }));
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByText('Payment deleted')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(KEYS.payments))).toHaveLength(0);
  });
});
