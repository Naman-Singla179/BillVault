import { screen } from '@testing-library/react';
import TransactionHistory from '../components/payment/TransactionHistory';
import { KEYS } from '../services/storage';
import { renderWithProviders, userEvent } from './testUtils';

function seedDirect({ customers = [], invoices = [], payments = [] }) {
  localStorage.setItem(KEYS.customers, JSON.stringify(customers));
  localStorage.setItem(KEYS.invoices, JSON.stringify(invoices));
  localStorage.setItem(KEYS.payments, JSON.stringify(payments));
}

describe('TransactionHistory', () => {
  test('shows "No payments recorded yet" empty state when payments are empty', () => {
    seedDirect({ customers: [], invoices: [], payments: [] });
    renderWithProviders(<TransactionHistory />, { route: '/payments?tab=transactions' });

    expect(screen.getByText('No payments recorded yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /go to overview/i })).toBeInTheDocument();
  });

  test('renders rows, filters by search/method/date, sorts, paginates, and shows filtered empty state', async () => {
    const customers = [
      { id: 'C-1', name: 'Alpha Builders' },
      { id: 'C-2', name: 'Zeta Supplies' },
    ];
    const invoices = [
      { id: 'INV-0001', customerId: 'C-1', total: 5000, dueDate: '2099-12-31', status: 'PARTIALLY PAID' },
      { id: 'INV-0002', customerId: 'C-2', total: 5000, dueDate: '2099-12-31', status: 'PARTIALLY PAID' },
    ];
    const payments = Array.from({ length: 12 }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      const isAlpha = i % 2 === 0;
      return {
        id: `PAY-${i + 1}`,
        invoiceId: isAlpha ? 'INV-0001' : 'INV-0002',
        date: `2026-11-${day}`,
        method: i === 11 ? 'Cheque' : isAlpha ? 'UPI' : 'Cash',
        amount: (i + 1) * 100,
      };
    });

    seedDirect({ customers, invoices, payments });

    const user = userEvent.setup();
    renderWithProviders(<TransactionHistory />, { route: '/payments?tab=transactions' });

    // Page 1 shows 10 newest items (PAY-12 .. PAY-3), total 12
    expect(screen.getByText(/Showing 1 to 10 of 12 payments/i)).toBeInTheDocument();
    expect(screen.getByText('PAY-12')).toBeInTheDocument();
    expect(screen.queryByText('PAY-1')).toBeNull();

    // Pagination page 2
    await user.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByText(/Showing 11 to 12 of 12 payments/i)).toBeInTheDocument();
    expect(screen.getByText('PAY-1')).toBeInTheDocument();

    // Sort by Amount ascending -> PAY-1 (100) back on page 1 and resets page to 1
    await user.click(screen.getByRole('button', { name: /amount/i }));
    await user.click(screen.getByRole('button', { name: /amount/i }));
    expect(screen.getByText(/Showing 1 to 10 of 12 payments/i)).toBeInTheDocument();
    expect(screen.getByText('PAY-1')).toBeInTheDocument();

    // Method filter "Other" matches Cheque (PAY-12)
    await user.selectOptions(screen.getByLabelText('Method'), 'Other');
    expect(screen.getByText(/Showing 1 to 1 of 1 payments, total ₹1200\.00 for these rows/i)).toBeInTheDocument();
    expect(screen.getByText('PAY-12')).toBeInTheDocument();

    // Clear filters restores all 12 rows
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText(/Showing 1 to 10 of 12 payments/i)).toBeInTheDocument();

    // Search + Date range filter
    await user.type(screen.getByLabelText('Search'), 'Alpha');
    await user.type(screen.getByLabelText('From'), '2026-11-01');
    await user.type(screen.getByLabelText('To'), '2026-11-05');
    // Alpha items are i=0 (Nov 01), i=2 (Nov 03), i=4 (Nov 05) -> 3 items
    expect(screen.getByText(/Showing 1 to 3 of 3 payments/i)).toBeInTheDocument();

    // Filter to non-matching search shows "No payments match your filters" + Clear filters
    await user.clear(screen.getByLabelText('Search'));
    await user.type(screen.getByLabelText('Search'), 'NOPE-999');
    expect(screen.getByText('No payments match your filters')).toBeInTheDocument();

    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
    expect(clearButtons).toHaveLength(2);
    await user.click(clearButtons[1]);
    expect(screen.getByText(/Showing 1 to 10 of 12 payments/i)).toBeInTheDocument();
  });
});
