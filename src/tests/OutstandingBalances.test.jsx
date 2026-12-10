import { screen, within } from '@testing-library/react';
import { Routes, Route, useLocation } from 'react-router-dom';
import OutstandingBalances from '../components/payment/OutstandingBalances';
import Payments from '../pages/Payments/Payments';
import { KEYS } from '../services/storage';
import { renderWithProviders, userEvent } from './testUtils';

function seedDirect({ customers = [], invoices = [], payments = [] }) {
  localStorage.setItem(KEYS.customers, JSON.stringify(customers));
  localStorage.setItem(KEYS.invoices, JSON.stringify(invoices));
  localStorage.setItem(KEYS.payments, JSON.stringify(payments));
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="loc-state">{JSON.stringify(location.state || null)}</div>;
}

describe('OutstandingBalances', () => {
  test('shows empty state when all non-draft invoices are paid', () => {
    seedDirect({
      customers: [{ id: 'C-1', name: 'Acme Builders' }],
      invoices: [
        { id: 'INV-1', customerId: 'C-1', total: 500, dueDate: '2026-12-01', status: 'PAID' },
        { id: 'INV-2', customerId: 'C-1', total: 900, dueDate: '2026-12-01', status: 'DRAFT' },
      ],
      payments: [{ id: 'P-1', invoiceId: 'INV-1', amount: 500, date: '2026-12-01' }],
    });

    renderWithProviders(<OutstandingBalances today="2026-12-10" />, {
      route: '/payments?tab=outstanding',
    });

    expect(screen.getByText('Nothing outstanding. All invoices are paid.')).toBeInTheDocument();
  });

  test('excludes paid & draft invoices, sorts overdue first, groups by customer, and Record payment navigates with invoiceId & remaining', async () => {
    seedDirect({
      customers: [
        { id: 'C-1', name: 'Acme Builders' },
        { id: 'C-2', name: 'Beta Traders' },
      ],
      invoices: [
        { id: 'INV-0001', customerId: 'C-1', total: 1000, dueDate: '2026-12-20', status: 'PENDING' }, // 600 remaining, Due in 10 days
        { id: 'INV-0002', customerId: 'C-2', total: 800, dueDate: '2026-12-05', status: 'PENDING' }, // 800 overdue 5d
        { id: 'INV-0003', customerId: 'C-2', total: 500, dueDate: '2026-12-25', status: 'PENDING' }, // 500 due in 15d
        { id: 'INV-DRAFT', customerId: 'C-1', total: 9000, dueDate: '2026-12-01', status: 'draft' },
        { id: 'INV-PAID', customerId: 'C-1', total: 300, dueDate: '2026-12-01', status: 'PAID' },
      ],
      payments: [
        { id: 'P-1', invoiceId: 'INV-0001', amount: 400, date: '2026-12-02' },
        { id: 'P-2', invoiceId: 'INV-PAID', amount: 300, date: '2026-12-01' },
      ],
    });

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route
          path="/payments"
          element={
            <>
              <OutstandingBalances today="2026-12-10" />
              <LocationProbe />
            </>
          }
        />
      </Routes>,
      { route: '/payments?tab=outstanding' }
    );

    // Summary metrics: total = 1900, overdue = 800, count = 3 (draft & paid excluded)
    expect(screen.getByText('Total outstanding').parentElement).toHaveTextContent('₹1900.00');
    expect(screen.getByText('Overdue amount').parentElement).toHaveTextContent('₹800.00');
    expect(screen.getByText('Invoices with a balance').parentElement).toHaveTextContent('3');
    expect(screen.queryByText(/INV-DRAFT/)).toBeNull();

    // First row must be overdue INV-0002
    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('INV-0002');
    expect(rows[1]).toHaveTextContent('5 days overdue');
    expect(within(rows[1]).getByText('₹800.00', { selector: '.payment-outstanding-cell' })).toBeInTheDocument();

    // Toggle to By customer and verify grouping
    await user.click(screen.getByRole('button', { name: 'By customer' }));
    const custRows = screen.getAllByRole('row');
    // Beta Traders has 1300 total (2 invoices), Acme Builders has 600 (1 invoice)
    expect(custRows[1]).toHaveTextContent('Beta Traders');
    expect(custRows[1]).toHaveTextContent('₹1300.00');
    expect(custRows[2]).toHaveTextContent('Acme Builders');
    expect(custRows[2]).toHaveTextContent('₹600.00');

    // Clicking Acme Builders switches back to By invoice filtered to Acme Builders (INV-0001, 600 remaining)
    await user.click(screen.getByText('Acme Builders'));
    expect(screen.getByRole('button', { name: 'By invoice' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('INV-0001')).toBeInTheDocument();
    expect(screen.queryByText('INV-0002')).toBeNull();

    // Verify Record payment navigates with invoiceId and remaining balance in location.state
    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    expect(screen.getByTestId('loc-state')).toHaveTextContent(
      JSON.stringify({ invoiceId: 'INV-0001', amount: 600 })
    );
  });

  test('Record payment button navigates to Overview tab with invoiceId and remaining balance prefilled', async () => {
    seedDirect({
      customers: [{ id: 'C-1', name: 'Acme Builders' }],
      invoices: [
        { id: 'INV-0001', customerId: 'C-1', total: 1000, dueDate: '2099-12-31', status: 'PARTIALLY PAID' },
      ],
      payments: [{ id: 'P-1', invoiceId: 'INV-0001', amount: 350, date: '2026-12-01' }],
    });

    const user = userEvent.setup();
    renderWithProviders(<Payments />, { route: '/payments?tab=outstanding' });

    await user.click(screen.getByRole('button', { name: 'Record payment' }));

    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('combobox')[0]).toHaveValue('INV-0001');
    expect(screen.getByPlaceholderText('Enter amount')).toHaveValue(650);
  });
});
