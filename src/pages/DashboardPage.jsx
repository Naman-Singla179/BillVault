import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { IndianRupee, FileText, Clock, AlertCircle, BarChart3 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatInvoiceId, parseLocalDate, calculateTotalPaid, calculateRemaining } from '../utils/paymentUtils';
import {
  calculateFinancialSummary,
  calculateMonthlyTrends,
  calculateMoMComparison,
  resolveInvoiceStatus,
  resolveCustomerName,
} from '../utils/invoiceUtils';
import './DashboardPage.css';

function getDaysUntilDue(dueDateString) {
  const due = parseLocalDate(dueDateString);
  if (!due) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffInMilliseconds = due.getTime() - today.getTime();
  return Math.round(diffInMilliseconds / (1000 * 60 * 60 * 24));
}

function getTrendBadgeClass(direction) {
  if (direction === 'up') return 'badge-success';
  if (direction === 'down') return 'badge-danger';
  return 'badge-neutral';
}

export default function DashboardPage({ profile }) {
  const navigate = useNavigate();
  const { invoices = [], payments = [], customers = [], loadDemoData } = useApp();
  const [showAllInvoices, setShowAllInvoices] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  async function handleSeedDemo() {
    setSeedingDemo(true);
    try {
      await loadDemoData();
    } finally {
      setSeedingDemo(false);
    }
  }

  const stats = useMemo(
    () => calculateFinancialSummary(invoices, payments),
    [invoices, payments]
  );

  const monthlyTrends = useMemo(
    () => calculateMonthlyTrends(invoices, payments),
    [invoices, payments]
  );

  const mom = useMemo(
    () => calculateMoMComparison(monthlyTrends),
    [monthlyTrends]
  );

  const dueSoonInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const status = resolveInvoiceStatus(inv, payments);
      if (status === 'PAID' || status === 'DRAFT' || status === 'CANCELLED') return false;
      const days = getDaysUntilDue(inv.dueDate);
      return days !== null && days >= 0 && days <= 7;
    });
  }, [invoices, payments]);

  const allInvoices = useMemo(() => [...invoices].reverse(), [invoices]);

  const SUMMARY_CARDS = [
    {
      id: 'revenue',
      title: 'Total Revenue',
      badge: mom.receivedBadge.text,
      badgeClass: getTrendBadgeClass(mom.receivedBadge.direction),
      value: `₹${stats.totalReceived.toFixed(2)}`,
      valueColor: '#158058',
      icon: <IndianRupee size={20} />,
    },
    {
      id: 'billed',
      title: 'Total Billed',
      badge: mom.billedBadge.text,
      badgeClass: getTrendBadgeClass(mom.billedBadge.direction),
      value: `₹${stats.totalBilled.toFixed(2)}`,
      valueColor: '#0f2433',
      icon: <FileText size={20} />,
    },
    {
      id: 'pending',
      title: 'Pending Payments',
      badge: `${stats.pendingCount} unpaid`,
      badgeClass: 'badge-warning',
      value: `₹${stats.pendingAmount.toFixed(2)}`,
      valueColor: '#b4690e',
      icon: <Clock size={20} />,
    },
    {
      id: 'overdue',
      title: 'Overdue Balance',
      badge: `${stats.overdueCount} critical`,
      badgeClass: 'badge-danger',
      value: `₹${stats.overdueAmount.toFixed(2)}`,
      valueColor: '#c9343b',
      isWarning: stats.overdueAmount > 0,
      icon: <AlertCircle size={20} />,
    },
  ];

  const bizName = profile?.name || 'Business Owner';

  return (
    <div className="dashboard-page">
      <div className="dashboard-hero-bg"></div>

      <div className="dashboard-content">
        {/* Header */}
        <header className="dashboard-header">
          <div>
            <h1 className="dashboard-greeting">Good afternoon,<br />{bizName}</h1>
            <p className="dashboard-subtitle">Here is your business financial overview.</p>
          </div>
          <div className="dashboard-header-actions" style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate('/reports')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <BarChart3 size={16} />
              Reports
            </button>
            <button className="btn btn-primary" onClick={() => navigate('/invoices/new')}>
              + Create Invoice
            </button>
          </div>
        </header>

        {/* 4 Summary Cards with Live MoM Badges */}
        <section className="dashboard-summary-cards">
          {SUMMARY_CARDS.map((card) => (
            <div key={card.id} className={`dashboard-card ${card.isWarning ? 'dashboard-card-warning' : ''}`}>
              <div className="dashboard-card-top">
                <div className="dashboard-card-icon" aria-hidden="true">
                  {card.icon}
                </div>
                <span className={`dashboard-card-badge ${card.badgeClass}`}>
                  {card.badge}
                </span>
              </div>
              <h2 className="dashboard-card-title">{card.title}</h2>
              <p className="dashboard-card-value" style={card.valueColor ? { color: card.valueColor } : {}}>
                {card.value}
              </p>
            </div>
          ))}
        </section>

        {/* Middle Row: Quick Actions + Due Soon Alerts */}
        <section className="dashboard-middle-grid">
          {/* Quick Actions Panel */}
          <div className="card dashboard-quick-actions">
            <div className="section-card-title">
              <span>Quick Actions</span>
            </div>
            <div className="quick-actions-list">
              <button
                className="quick-action-btn"
                onClick={() => navigate('/invoices/new')}
              >
                <strong>+ New Invoice</strong>
                <span>Create and bill client</span>
              </button>

              <button
                className="quick-action-btn"
                onClick={() => navigate('/reports')}
              >
                <strong>Reports &amp; Analytics</strong>
                <span>Revenue trends &amp; cash flow</span>
              </button>

              <button
                className="quick-action-btn"
                onClick={() => navigate('/payments')}
              >
                <strong>Record Payment</strong>
                <span>Log settlements &amp; UPI</span>
              </button>

              <button
                className="quick-action-btn"
                onClick={() => navigate('/invoices')}
              >
                <strong>Browse All Invoices</strong>
                <span>Filter, search &amp; print PDF</span>
              </button>
            </div>
          </div>

          {/* Due Soon Alerts Card */}
          <div className="card dashboard-due-soon">
            <div className="section-card-title">
              <span>Due Soon Alerts (Next 7 Days)</span>
              <span className="due-soon-count-pill">{dueSoonInvoices.length} Pending</span>
            </div>

            {dueSoonInvoices.length === 0 ? (
              <p className="due-soon-all-clear">
                ✓ All caught up! No customer invoices are due in the next 7 days.
              </p>
            ) : (
              <div className="due-soon-items">
                {dueSoonInvoices.map((inv) => {
                  const days = getDaysUntilDue(inv.dueDate);
                  const daysText =
                    days === 0
                      ? 'Due today!'
                      : `Due in ${days} ${days === 1 ? 'day' : 'days'}`;
                  const remaining = calculateRemaining(inv.total, calculateTotalPaid(payments, inv.id));

                  return (
                    <div key={inv.id} className="due-soon-row">
                      <div className="due-soon-row-meta">
                        <strong>{resolveCustomerName(inv.customerId, customers, inv.customerName)}</strong>
                        <span className="due-soon-days-tag">
                          ({formatInvoiceId(inv.id)}) • {daysText}
                        </span>
                      </div>
                      <div className="due-soon-row-actions">
                        <span className="due-soon-amount">
                          ₹{remaining.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          className="action-btn-sm due-soon-collect-btn"
                          onClick={() =>
                            navigate(`/payments?invoiceId=${encodeURIComponent(inv.id)}`, {
                              state: { invoiceId: inv.id, amount: remaining },
                            })
                          }
                        >
                          Collect
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Recent Invoices Table */}
        <section className="dashboard-recent">
          <div className="dashboard-recent-header">
            <h2>{showAllInvoices ? 'All Transactions' : 'Recent Invoices'}</h2>
            {allInvoices.length > 5 && (
              <button className="btn-link" onClick={() => setShowAllInvoices(!showAllInvoices)}>
                {showAllInvoices ? 'Show Less ←' : 'View More →'}
              </button>
            )}
          </div>

          {allInvoices.length > 0 ? (
            <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '600px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #dce9ee', background: '#f1f7f9' }}>
                    <th style={{ padding: '14px 20px', color: '#4a6274', fontSize: '13px', fontWeight: 600 }}>ID</th>
                    <th style={{ padding: '14px 20px', color: '#4a6274', fontSize: '13px', fontWeight: 600 }}>Customer</th>
                    <th style={{ padding: '14px 20px', color: '#4a6274', fontSize: '13px', fontWeight: 600 }}>Date</th>
                    <th style={{ padding: '14px 20px', color: '#4a6274', fontSize: '13px', fontWeight: 600 }}>Total</th>
                    <th style={{ padding: '14px 20px', color: '#4a6274', fontSize: '13px', fontWeight: 600 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(showAllInvoices ? allInvoices : allInvoices.slice(0, 5)).map((inv, index, arr) => {
                    const custName = resolveCustomerName(inv.customerId, customers, inv.customerName);
                    const isLast = index === arr.length - 1;

                    const displayStatus = resolveInvoiceStatus(inv, payments);
                    let statusColor = '#c9343b';
                    if (displayStatus === 'PAID') statusColor = '#158058';
                    if (displayStatus === 'PENDING' || displayStatus === 'PARTIALLY PAID') statusColor = '#b4690e';
                    if (displayStatus === 'DRAFT') statusColor = '#6c8293';

                    return (
                      <tr key={inv.id} style={{ borderBottom: isLast ? 'none' : '1px solid #dce9ee' }}>
                        <td style={{ padding: '14px 20px' }}>
                          <button
                            type="button"
                            onClick={() => navigate(`/invoice-preview/${encodeURIComponent(inv.id)}`)}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              color: '#13547a',
                              fontFamily: 'monospace',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                            title="Preview Invoice"
                          >
                            {formatInvoiceId(inv.id)}
                          </button>
                        </td>
                        <td style={{ padding: '14px 20px', color: '#0f2433', fontWeight: 500 }}>
                          {custName}
                        </td>
                        <td style={{ padding: '14px 20px', color: '#4a6274' }}>
                          {inv.date || '—'}
                        </td>
                        <td style={{ padding: '14px 20px', color: '#0f2433', fontWeight: 600 }}>
                          ₹{Number(inv.total || 0).toFixed(2)}
                        </td>
                        <td style={{ padding: '14px 20px', color: statusColor, fontWeight: 700, fontSize: '12.5px' }}>
                          {displayStatus}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="dashboard-empty-state card">
              <div className="dashboard-empty-icon">
                <FileText size={48} strokeWidth={1.5} />
              </div>
              <h3>No invoices yet</h3>
              <p>Create your first invoice or load sample construction data to explore.</p>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={() => navigate('/invoices/new')}>
                  Create Invoice
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={seedingDemo}
                  onClick={handleSeedDemo}
                >
                  {seedingDemo ? 'Loading Sample Data...' : 'Load Sample Data'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
