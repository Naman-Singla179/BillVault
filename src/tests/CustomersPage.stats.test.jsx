import { screen, within } from '@testing-library/react';
import CustomersPage from '../pages/CustomersPage';
import { renderWithProviders, seedStorage } from './testUtils';

function getKpiCard(labelText) {
  const label = screen.getByText(labelText);
  return label.closest('.product-stat-card');
}

describe('CustomersPage KPI cards and Settled Clients metric', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('renders the 4 KPI cards in .product-stats-grid and counts PENDING clients as NOT settled', () => {
    const customers = [
      { id: 'C-1', name: 'Aarav Infra' },
      { id: 'C-2', name: 'Bhavna Traders' },
      { id: 'C-3', name: 'Chandra Steels' },
    ];
    const invoices = [
      { id: 'INV-0001', customerId: 'C-1', total: 29495, dueDate: '2099-12-31', status: 'PENDING' },
      { id: 'INV-0002', customerId: 'C-2', total: 141600, dueDate: '2099-12-31', status: 'PENDING' },
      { id: 'INV-0003', customerId: 'C-3', total: 58995, dueDate: '2099-12-31', status: 'PENDING' },
    ];
    seedStorage({ customers, invoices, payments: [] });

    const { container } = renderWithProviders(
      <CustomersPage customers={customers} onAdd={jest.fn()} onUpdate={jest.fn()} onDelete={jest.fn()} />,
      { route: '/customers' }
    );

    const grid = container.querySelector('.product-stats-grid');
    expect(grid).toBeInTheDocument();
    expect(grid.querySelectorAll('.product-stat-card')).toHaveLength(4);

    expect(within(getKpiCard('Total Customers')).getByText('3')).toBeInTheDocument();
    expect(within(getKpiCard('Overdue Accounts')).getByText('0')).toBeInTheDocument();
    expect(within(getKpiCard('Total Receivables')).getByText('₹2,30,090')).toBeInTheDocument();
    // All 3 customers have pending balances > 0, so Settled Clients must be 0 (not 3)
    expect(within(getKpiCard('Settled Clients')).getByText('0')).toBeInTheDocument();
  });

  test('counts a customer as Settled only when remaining outstanding balance is 0', () => {
    const customers = [
      { id: 'C-1', name: 'Paid Client' },
      { id: 'C-2', name: 'Draft Only Client' },
      { id: 'C-3', name: 'Partial Client' },
      { id: 'C-4', name: 'Overdue Client' },
    ];
    const invoices = [
      { id: 'INV-1', customerId: 'C-1', total: 1000, dueDate: '2099-12-31', status: 'PENDING' },
      { id: 'INV-2', customerId: 'C-2', total: 5000, dueDate: '2099-12-31', status: 'DRAFT' },
      { id: 'INV-3', customerId: 'C-3', total: 1000, dueDate: '2099-12-31', status: 'PENDING' },
      { id: 'INV-4', customerId: 'C-4', total: 2000, dueDate: '2020-01-01', status: 'PENDING' },
    ];
    const payments = [
      { id: 'PAY-1', invoiceId: 'INV-1', amount: 1000, date: '2026-12-01', method: 'UPI' },
      { id: 'PAY-2', invoiceId: 'INV-3', amount: 400, date: '2026-12-02', method: 'Cash' },
    ];
    seedStorage({ customers, invoices, payments });

    renderWithProviders(
      <CustomersPage customers={customers} onAdd={jest.fn()} onUpdate={jest.fn()} onDelete={jest.fn()} />,
      { route: '/customers' }
    );

    expect(within(getKpiCard('Total Customers')).getByText('4')).toBeInTheDocument();
    expect(within(getKpiCard('Overdue Accounts')).getByText('1')).toBeInTheDocument();
    expect(within(getKpiCard('Total Receivables')).getByText('₹2,600')).toBeInTheDocument();
    // C-1 (paid in full) + C-2 (draft only -> 0 active outstanding) = 2 settled clients
    expect(within(getKpiCard('Settled Clients')).getByText('2')).toBeInTheDocument();
  });
});
