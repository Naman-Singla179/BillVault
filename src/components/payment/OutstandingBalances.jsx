import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import {
  buildOutstanding,
  groupOutstandingByCustomer,
  paginate,
} from '../../utils/paymentTracking';
import { formatMoney } from '../../utils/shareUtils';
import Pagination from '../common/Pagination';
import PaymentStatus from './PaymentStatus';
import './PaymentTracking.css';

const PAGE_SIZE = 10;

function OutstandingBalances({ today }) {
  const { invoices = [], payments = [], customers = [] } = useApp();
  const navigate = useNavigate();

  const [view, setView] = useState('invoice');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);

  const allOutstanding = buildOutstanding(invoices, payments, customers, today);

  const totalOutstandingPaise = allOutstanding.reduce(
    (sum, row) => sum + Math.round((Number(row.remaining) || 0) * 100),
    0
  );
  const overdueAmountPaise = allOutstanding.reduce((sum, row) => {
    const isOverdueRow =
      row.daysOverdue > 0 ||
      String(row.status || '').trim().toUpperCase() === 'OVERDUE';
    return isOverdueRow
      ? sum + Math.round((Number(row.remaining) || 0) * 100)
      : sum;
  }, 0);

  if (allOutstanding.length === 0) {
    return (
      <div className="card empty-state">
        <h3>Nothing outstanding. All invoices are paid.</h3>
        <p>Every non-draft invoice currently has a zero balance.</p>
      </div>
    );
  }

  const term = search.trim().toLowerCase();
  const expectedStatus = statusFilter.trim().toUpperCase();

  const filteredInvoices = allOutstanding.filter((row) => {
    if (expectedStatus !== 'ALL') {
      if (String(row.status || '').trim().toUpperCase() !== expectedStatus) {
        return false;
      }
    }
    if (term) {
      const matchLabel = String(row.label || '').toLowerCase().includes(term);
      const matchId = String(row.invoiceId || '').toLowerCase().includes(term);
      const matchCust = String(row.customerName || '').toLowerCase().includes(term);
      if (!matchLabel && !matchId && !matchCust) return false;
    }
    return true;
  });

  const customerGroups = groupOutstandingByCustomer(
    expectedStatus === 'ALL'
      ? allOutstanding
      : allOutstanding.filter(
          (row) =>
            String(row.status || '').trim().toUpperCase() === expectedStatus
        )
  ).filter((group) =>
    term ? String(group.customerName || '').toLowerCase().includes(term) : true
  );

  const activeRows = view === 'invoice' ? filteredInvoices : customerGroups;
  const paged = paginate(activeRows, page, PAGE_SIZE);

  function handleClear() {
    setSearch('');
    setStatusFilter('All');
    setPage(1);
  }

  function handleCustomerClick(customerName) {
    setView('invoice');
    setSearch(customerName);
    setStatusFilter('All');
    setPage(1);
  }

  return (
    <div>
      <section
        className="payment-kpi-grid payment-kpi-grid--three"
        aria-label="Outstanding summary"
      >
        <div className="card payment-kpi-card">
          <span className="payment-kpi-label">Total outstanding</span>
          <div className="payment-kpi-value">
            {formatMoney(totalOutstandingPaise / 100)}
          </div>
        </div>

        <div className="card payment-kpi-card">
          <span className="payment-kpi-label">Overdue amount</span>
          <div className="payment-kpi-value payment-kpi-delta-neg">
            {formatMoney(overdueAmountPaise / 100)}
          </div>
        </div>

        <div className="card payment-kpi-card">
          <span className="payment-kpi-label">Invoices with a balance</span>
          <div className="payment-kpi-value">{allOutstanding.length}</div>
        </div>
      </section>

      <div className="card payment-toolbar">
        <div className="payment-view-toggle" role="group" aria-label="View mode">
          <button
            type="button"
            className={view === 'invoice' ? 'btn btn-primary' : 'btn btn-secondary'}
            aria-pressed={view === 'invoice'}
            onClick={() => {
              setView('invoice');
              setPage(1);
            }}
          >
            By invoice
          </button>
          <button
            type="button"
            className={view === 'customer' ? 'btn btn-primary' : 'btn btn-secondary'}
            aria-pressed={view === 'customer'}
            onClick={() => {
              setView('customer');
              setPage(1);
            }}
          >
            By customer
          </button>
        </div>

        <div className="form-field">
          <label htmlFor="out-search">Search</label>
          <input
            id="out-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={
              view === 'invoice' ? 'Invoice or customer...' : 'Customer name...'
            }
          />
        </div>

        <div className="form-field">
          <label htmlFor="out-status">Status</label>
          <select
            id="out-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All</option>
            <option value="OVERDUE">Overdue</option>
            <option value="PENDING">Pending</option>
            <option value="PARTIALLY PAID">Partially paid</option>
          </select>
        </div>
      </div>

      {activeRows.length === 0 ? (
        <div className="card empty-state">
          <h3>No outstanding items match your filters</h3>
          <p style={{ marginBottom: '16px' }}>
            Try adjusting your search or status filter.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClear}
          >
            Clear filters
          </button>
        </div>
      ) : view === 'invoice' ? (
        <>
          <div className="card payment-table-card">
            <div className="payment-table-wrap">
              <table className="payment-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Customer</th>
                    <th>Due Date</th>
                    <th>Timeline</th>
                    <th>Total</th>
                    <th>Paid</th>
                    <th>Remaining</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.items.map((row) => (
                    <tr key={row.invoiceId}>
                      <td>{row.label}</td>
                      <td>{row.customerName}</td>
                      <td>{row.dueDate || '—'}</td>
                      <td>
                        {row.daysOverdue > 0
                          ? `${row.daysOverdue} days overdue`
                          : row.dueInDays !== null
                            ? `Due in ${row.dueInDays} days`
                            : '—'}
                      </td>
                      <td>{formatMoney(row.total)}</td>
                      <td>{formatMoney(row.paid)}</td>
                      <td className="payment-outstanding-cell">
                        {formatMoney(row.remaining)}
                      </td>
                      <td>
                        <PaymentStatus status={row.status} />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-primary payment-btn-sm"
                          onClick={() =>
                            navigate(`/payments?invoiceId=${encodeURIComponent(row.invoiceId)}`, {
                              state: {
                                invoiceId: row.invoiceId,
                                amount: row.remaining,
                              },
                            })
                          }
                        >
                          Record payment
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Pagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onPageChange={setPage}
          />
        </>
      ) : (
        <>
          <div className="card payment-table-card">
            <div className="payment-table-wrap">
              <table className="payment-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Invoices</th>
                    <th>Total Outstanding</th>
                    <th>Overdue Amount</th>
                    <th>Oldest Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.items.map((group) => (
                    <tr
                      key={group.customerName}
                      className="payment-clickable-row"
                      tabIndex={0}
                      onClick={() => handleCustomerClick(group.customerName)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleCustomerClick(group.customerName);
                        }
                      }}
                    >
                      <td>{group.customerName}</td>
                      <td>{group.invoiceCount}</td>
                      <td className="payment-outstanding-cell">
                        {formatMoney(group.totalOutstanding)}
                      </td>
                      <td className="payment-kpi-delta-neg">
                        {formatMoney(group.overdueAmount)}
                      </td>
                      <td>{group.oldestDueDate || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Pagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}

export default OutstandingBalances;
