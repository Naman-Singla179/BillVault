import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Download, TrendingUp, IndianRupee, Clock, AlertCircle, BarChart3 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateFinancialSummary,
  calculateMonthlyTrends,
  calculateMoMComparison,
  calculateTopCustomers,
  formatINR,
  getMonthKey,
} from '../utils/invoiceUtils';
import './ReportsPage.css';

function formatCompactINR(value) {
  const num = Number(value) || 0;
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(1)}L`;
  }
  if (num >= 1000) {
    return `₹${(num / 1000).toFixed(0)}k`;
  }
  return `₹${num}`;
}

function CustomChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="reports-tooltip">
      <div className="reports-tooltip-title">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="reports-tooltip-row">
          <span className="reports-tooltip-dot" style={{ background: entry.color }} />
          <span>{entry.name}:</span>
          <strong>{formatINR(entry.value)}</strong>
        </div>
      ))}
    </div>
  );
}

function ReportsPage() {
  const navigate = useNavigate();
  const { invoices = [], payments = [], customers = [] } = useApp();
  const [timeframe, setTimeframe] = useState('6');

  const monthlyTrends = useMemo(() => {
    const limit = timeframe === 'ALL' ? null : Number(timeframe);
    return calculateMonthlyTrends(invoices, payments, limit);
  }, [invoices, payments, timeframe]);

  const { scopedInvoices, scopedPayments } = useMemo(() => {
    if (timeframe === 'ALL') {
      return { scopedInvoices: invoices, scopedPayments: payments };
    }
    const allowedMonths = new Set(monthlyTrends.map((m) => m.monthKey));
    return {
      scopedInvoices: invoices.filter((inv) => allowedMonths.has(getMonthKey(inv?.date))),
      scopedPayments: payments.filter((p) => allowedMonths.has(getMonthKey(p?.date))),
    };
  }, [invoices, payments, monthlyTrends, timeframe]);

  const summary = useMemo(
    () => calculateFinancialSummary(scopedInvoices, scopedPayments),
    [scopedInvoices, scopedPayments]
  );

  const mom = useMemo(
    () => calculateMoMComparison(monthlyTrends),
    [monthlyTrends]
  );

  const topCustomers = useMemo(
    () => calculateTopCustomers(scopedInvoices, scopedPayments, customers, 6),
    [scopedInvoices, scopedPayments, customers]
  );

  function handleExportCsv() {
    const headers = ['Month', 'Invoices', 'Payments', 'Billed (INR)', 'Received (INR)', 'Uncollected (INR)', 'Collection %'];
    const rows = monthlyTrends.map((row) => [
      row.label,
      row.invoiceCount,
      row.paymentCount,
      row.billed,
      row.received,
      row.outstanding,
      `${row.collectionRate}%`,
    ]);
    const csvContent = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `billvault-report-${timeframe === 'ALL' ? 'all-time' : `last-${timeframe}m`}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function getBadgeClass(direction) {
    if (direction === 'up') return 'badge-success';
    if (direction === 'down') return 'badge-danger';
    return 'badge-neutral';
  }

  return (
    <div className="page reports-page">
      <div className="page-header reports-header">
        <div>
          <h1>Reports &amp; Analytics</h1>
          <p>Monthly revenue trends, cash flow summary, and top customer receivables.</p>
        </div>

        <div className="reports-controls">
          <label htmlFor="reports-timeframe" className="sr-only">Timeframe</label>
          <select
            id="reports-timeframe"
            className="reports-select"
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            aria-label="Report timeframe"
          >
            <option value="3">Last 3 Months</option>
            <option value="6">Last 6 Months</option>
            <option value="12">Last 12 Months</option>
            <option value="ALL">All Time</option>
          </select>

          <button
            type="button"
            className="btn btn-primary reports-export-btn"
            onClick={handleExportCsv}
            disabled={monthlyTrends.length === 0}
          >
            <Download size={16} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <section className="reports-kpi-grid" aria-label="Financial summary metrics">
        <div className="card reports-kpi-card">
          <div className="reports-kpi-top">
            <span className="reports-kpi-icon"><IndianRupee size={18} aria-hidden="true" /></span>
            <span className={`reports-kpi-badge ${getBadgeClass(mom.billedBadge.direction)}`}>
              {mom.billedBadge.text}
            </span>
          </div>
          <span className="reports-kpi-label">Total Billed</span>
          <strong className="reports-kpi-value">{formatINR(summary.totalBilled)}</strong>
          <span className="reports-kpi-sub">{summary.activeInvoiceCount} active invoices</span>
        </div>

        <div className="card reports-kpi-card">
          <div className="reports-kpi-top">
            <span className="reports-kpi-icon"><TrendingUp size={18} aria-hidden="true" /></span>
            <span className={`reports-kpi-badge ${getBadgeClass(mom.receivedBadge.direction)}`}>
              {mom.receivedBadge.text}
            </span>
          </div>
          <span className="reports-kpi-label">Total Received</span>
          <strong className="reports-kpi-value reports-val-green">{formatINR(summary.totalReceived)}</strong>
          <span className="reports-kpi-sub">{summary.collectionRate}% collection rate</span>
        </div>

        <div className="card reports-kpi-card">
          <div className="reports-kpi-top">
            <span className="reports-kpi-icon"><Clock size={18} aria-hidden="true" /></span>
            <span className="reports-kpi-badge badge-warning">
              {summary.pendingCount + summary.overdueCount} unpaid
            </span>
          </div>
          <span className="reports-kpi-label">Outstanding Balance</span>
          <strong className="reports-kpi-value reports-val-amber">{formatINR(summary.totalOutstanding)}</strong>
          <span className="reports-kpi-sub">Avg invoice: {formatINR(summary.averageInvoiceValue)}</span>
        </div>

        <div className="card reports-kpi-card">
          <div className="reports-kpi-top">
            <span className="reports-kpi-icon"><AlertCircle size={18} aria-hidden="true" /></span>
            <span className="reports-kpi-badge badge-danger">
              {summary.overdueCount} overdue
            </span>
          </div>
          <span className="reports-kpi-label">Overdue Amount</span>
          <strong className="reports-kpi-value reports-val-red">{formatINR(summary.overdueAmount)}</strong>
          <span className="reports-kpi-sub">
            {summary.draftCount > 0 ? `${summary.draftCount} draft excluded` : 'Past due date'}
          </span>
        </div>
      </section>

      {monthlyTrends.length === 0 ? (
        <div className="card reports-empty-state">
          <BarChart3 size={44} strokeWidth={1.5} aria-hidden="true" />
          <h2>No financial data to report yet</h2>
          <p>Create invoices and record payments to unlock monthly comparisons and cash flow charts.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/invoices/new')}>
            + Create Invoice
          </button>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <section className="reports-charts-grid">
            <div className="card reports-chart-card">
              <div className="reports-card-head">
                <div>
                  <h2>Monthly Revenue &amp; Billed Comparison</h2>
                  <p>Side-by-side billed totals vs. payments received per month</p>
                </div>
              </div>
              <div className="reports-chart-wrap" style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={monthlyTrends} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(154, 161, 175, 0.14)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#9aa1af', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatCompactINR} tick={{ fill: '#9aa1af', fontSize: 12 }} axisLine={false} tickLine={false} width={60} />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar dataKey="billed" name="Billed" fill="#d9a441" radius={[5, 5, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="received" name="Received" fill="#3fb67f" radius={[5, 5, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card reports-chart-card">
              <div className="reports-card-head">
                <div>
                  <h2>Cash Flow Summary</h2>
                  <p>Net collected inflow trajectory</p>
                </div>
              </div>

              <div className="cashflow-metrics-strip">
                <div>
                  <span>Net Inflow</span>
                  <strong className="reports-val-green">{formatINR(summary.totalReceived)}</strong>
                </div>
                <div>
                  <span>Pending</span>
                  <strong className="reports-val-amber">{formatINR(summary.pendingAmount)}</strong>
                </div>
                <div>
                  <span>Collection Rate</span>
                  <strong>{summary.collectionRate}%</strong>
                </div>
              </div>

              <div className="reports-chart-wrap" style={{ width: '100%', height: 210 }}>
                <ResponsiveContainer width="100%" height={210}>
                  <AreaChart data={monthlyTrends} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <defs>
                      <linearGradient id="cashflowFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3fb67f" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#3fb67f" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(154, 161, 175, 0.14)" vertical={false} />
                    <XAxis dataKey="shortLabel" tick={{ fill: '#9aa1af', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatCompactINR} tick={{ fill: '#9aa1af', fontSize: 12 }} axisLine={false} tickLine={false} width={54} />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="received"
                      name="Net Inflow"
                      stroke="#3fb67f"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#cashflowFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Bottom Grid: Top Customers + Monthly Revenue Table */}
          <section className="reports-tables-grid">
            <div className="card reports-table-card">
              <div className="reports-card-head">
                <div>
                  <h2>Top Customers</h2>
                  <p>Ranked by total billed volume and collection progress</p>
                </div>
                <Link to="/customers" className="btn-link">View All →</Link>
              </div>

              {topCustomers.length === 0 ? (
                <p className="reports-muted-note">No customer invoices in the selected period.</p>
              ) : (
                <div className="reports-table-scroll">
                  <table className="reports-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Invoices</th>
                        <th>Billed</th>
                        <th>Paid</th>
                        <th>Collection</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topCustomers.map((cust) => {
                        const matchedCustomer = customers.find(
                          (c) => String(c.id) === String(cust.customerId) || c.name === cust.name
                        );
                        return (
                          <tr key={cust.customerId}>
                            <td>
                              {matchedCustomer ? (
                                <Link to={`/customers/${matchedCustomer.id}/ledger`} className="reports-customer-link">
                                  {cust.name}
                                </Link>
                              ) : (
                                <strong>{cust.name}</strong>
                              )}
                            </td>
                            <td>{cust.invoiceCount}</td>
                            <td>{formatINR(cust.totalBilled)}</td>
                            <td className="reports-val-green">{formatINR(cust.totalPaid)}</td>
                            <td>
                              <div className="reports-progress-cell">
                                <div className="reports-progress-track">
                                  <div
                                    className="reports-progress-fill"
                                    style={{ width: `${cust.collectionRate}%` }}
                                  />
                                </div>
                                <span>{cust.collectionRate}%</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card reports-table-card">
              <div className="reports-card-head">
                <div>
                  <h2>Monthly Revenue Report</h2>
                  <p>Period-by-period billing and settlement breakdown</p>
                </div>
              </div>
              <div className="reports-table-scroll">
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Invoices</th>
                      <th>Billed</th>
                      <th>Received</th>
                      <th>Gap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...monthlyTrends].reverse().map((row) => (
                      <tr key={row.monthKey}>
                        <td><strong>{row.label}</strong></td>
                        <td>{row.invoiceCount}</td>
                        <td>{formatINR(row.billed)}</td>
                        <td className="reports-val-green">{formatINR(row.received)}</td>
                        <td className={row.outstanding > 0 ? 'reports-val-amber' : ''}>
                          {formatINR(row.outstanding)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default ReportsPage;
