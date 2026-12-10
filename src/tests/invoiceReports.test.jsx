import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { AppProvider } from '../context/AppContext';
import ReportsPage from '../pages/ReportsPage';
import { KEYS } from '../services/storage';

// Provide fixed dimensions for Recharts ResponsiveContainer in JSDOM
jest.mock('recharts', () => {
  const actual = jest.requireActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div style={{ width: 640, height: 280 }}>{children}</div>
    ),
  };
});

describe('ReportsPage Analytics & Financial Summaries', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('displays computed KPIs, monthly comparison charts, cash flow summary, and top customers', async () => {
    const user = userEvent.setup();

    const customers = [
      { id: 1, name: 'Skyline Heights' },
      { id: 2, name: 'Prestige Towers' },
    ];
    const invoices = [
      { id: 'INV-0001', customerId: 1, date: '2026-07-10', dueDate: '2026-07-20', total: 100000, status: 'PAID' },
      { id: 'INV-0002', customerId: 2, date: '2026-08-12', dueDate: '2020-01-01', total: 150000, status: 'OVERDUE' },
      { id: 'INV-0003', customerId: 1, date: '2026-09-15', dueDate: '2099-12-31', total: 200000, status: 'PENDING' },
      { id: 'INV-0004', customerId: 2, date: '2026-10-18', dueDate: '2099-12-31', total: 50000, status: 'PENDING' },
    ];
    const payments = [
      { id: 'PAY-1', invoiceId: 'INV-0001', amount: 100000, method: 'UPI', date: '2026-07-15' },
      { id: 'PAY-2', invoiceId: 'INV-0003', amount: 100000, method: 'Cash', date: '2026-09-20' },
    ];

    localStorage.setItem(KEYS.customers, JSON.stringify(customers));
    localStorage.setItem(KEYS.invoices, JSON.stringify(invoices));
    localStorage.setItem(KEYS.payments, JSON.stringify(payments));

    render(
      <MemoryRouter>
        <ToastProvider>
          <AppProvider>
            <ReportsPage />
          </AppProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /Reports & Analytics/i })).toBeInTheDocument();

    const billedCard = screen.getByText('Total Billed').closest('.reports-kpi-card');
    const receivedCard = screen.getByText('Total Received').closest('.reports-kpi-card');
    const outstandingCard = screen.getByText('Outstanding Balance').closest('.reports-kpi-card');
    const overdueCard = screen.getByText('Overdue Amount').closest('.reports-kpi-card');

    expect(within(billedCard).getByText('₹5,00,000')).toBeInTheDocument();
    expect(within(receivedCard).getByText('₹2,00,000')).toBeInTheDocument();
    expect(within(outstandingCard).getByText('₹3,00,000')).toBeInTheDocument();
    expect(within(overdueCard).getByText('₹1,50,000')).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: /Monthly Revenue & Billed Comparison/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Cash Flow Summary/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Top Customers/i })).toBeInTheDocument();
    expect(screen.getByText('Skyline Heights')).toBeInTheDocument();
    expect(screen.getByText('Prestige Towers')).toBeInTheDocument();

    // Switch timeframe to Last 3 Months (Aug, Sep, Oct -> total billed 4,00,000)
    await user.selectOptions(screen.getByLabelText(/Report timeframe/i), '3');
    expect(within(billedCard).getByText('₹4,00,000')).toBeInTheDocument();
  });

  test('renders empty state gracefully when no invoices are present', () => {
    localStorage.setItem(KEYS.customers, JSON.stringify([{ id: 1, name: 'Solo Client' }]));
    localStorage.setItem(KEYS.invoices, JSON.stringify([]));
    localStorage.setItem(KEYS.payments, JSON.stringify([]));

    render(
      <MemoryRouter>
        <ToastProvider>
          <AppProvider>
            <ReportsPage />
          </AppProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/No financial data to report yet/i)).toBeInTheDocument();
  });
});
