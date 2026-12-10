import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import {
  buildTransactions,
  filterTransactions,
  sortTransactions,
  paginate,
} from '../../utils/paymentTracking';
import { formatMoney } from '../../utils/shareUtils';
import Pagination from '../common/Pagination';
import PaymentStatus from './PaymentStatus';
import PaymentDetailsModal from './PaymentDetailsModal';
import './PaymentTracking.css';

const PAGE_SIZE = 10;

function TransactionHistory() {
  const { payments = [], invoices = [], customers = [] } = useApp();

  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('All');
  const [status, setStatus] = useState('All');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [selectedPaymentId, setSelectedPaymentId] = useState(null);

  const allTransactions = buildTransactions(payments, invoices, customers);
  const filtered = filterTransactions(allTransactions, {
    search,
    method,
    status,
    from,
    to,
  });
  const sorted = sortTransactions(filtered, sort);
  const paged = paginate(sorted, page, PAGE_SIZE);

  const pageTotalPaise = paged.items.reduce(
    (sum, row) => sum + Math.round((Number(row.amount) || 0) * 100),
    0
  );
  const pageTotal = pageTotalPaise / 100;

  const selectedPayment =
    selectedPaymentId !== null
      ? payments.find((p) => String(p.id) === String(selectedPaymentId)) || null
      : null;

  function handleSort(key) {
    setSort((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' };
      }
      return { key, dir: key === 'customer' ? 'asc' : 'desc' };
    });
    setPage(1);
  }

  function handleClearFilters() {
    setSearch('');
    setMethod('All');
    setStatus('All');
    setFrom('');
    setTo('');
    setPage(1);
  }

  function sortIndicator(key) {
    if (sort.key !== key) return '↕';
    return sort.dir === 'desc' ? '↓' : '↑';
  }

  if (allTransactions.length === 0) {
    return (
      <div className="card empty-state">
        <h3>No payments recorded yet</h3>
        <p style={{ marginBottom: '16px' }}>
          Record a payment from the Overview tab to see your transaction history.
        </p>
        <Link to={{ search: '' }} className="btn btn-primary">
          Go to Overview
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="card payment-toolbar">
        <div className="form-field">
          <label htmlFor="tx-search">Search</label>
          <input
            id="tx-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Payment ID, invoice, customer..."
          />
        </div>

        <div className="form-field">
          <label htmlFor="tx-method">Method</label>
          <select
            id="tx-method"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All</option>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Card">Card</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="tx-status">Invoice status</label>
          <select
            id="tx-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All</option>
            <option value="PAID">PAID</option>
            <option value="PARTIALLY PAID">PARTIALLY PAID</option>
            <option value="OVERDUE">OVERDUE</option>
            <option value="PENDING">PENDING</option>
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="tx-from">From</label>
          <input
            id="tx-from"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="form-field">
          <label htmlFor="tx-to">To</label>
          <input
            id="tx-to"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="payment-toolbar-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClearFilters}
          >
            Clear filters
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <h3>No payments match your filters</h3>
          <p style={{ marginBottom: '16px' }}>
            Try changing or clearing your search and filter criteria.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClearFilters}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <p className="payment-summary-line">
            Showing {paged.from} to {paged.to} of {paged.total} payments, total{' '}
            {formatMoney(pageTotal)} for these rows
          </p>

          <div className="card payment-table-card">
            <div className="payment-table-wrap">
              <table className="payment-table">
                <thead>
                  <tr>
                    <th
                      aria-sort={
                        sort.key === 'date'
                          ? sort.dir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                    >
                      <button
                        type="button"
                        className="payment-sort-btn"
                        onClick={() => handleSort('date')}
                      >
                        <span>Date</span>
                        <span aria-hidden="true">{sortIndicator('date')}</span>
                      </button>
                    </th>
                    <th>Payment</th>
                    <th>Invoice</th>
                    <th
                      aria-sort={
                        sort.key === 'customer'
                          ? sort.dir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                    >
                      <button
                        type="button"
                        className="payment-sort-btn"
                        onClick={() => handleSort('customer')}
                      >
                        <span>Customer</span>
                        <span aria-hidden="true">
                          {sortIndicator('customer')}
                        </span>
                      </button>
                    </th>
                    <th>Method</th>
                    <th
                      aria-sort={
                        sort.key === 'amount'
                          ? sort.dir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                    >
                      <button
                        type="button"
                        className="payment-sort-btn"
                        onClick={() => handleSort('amount')}
                      >
                        <span>Amount</span>
                        <span aria-hidden="true">
                          {sortIndicator('amount')}
                        </span>
                      </button>
                    </th>
                    <th>Invoice status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.items.map((row) => (
                    <tr
                      key={row.id}
                      className="payment-clickable-row"
                      onClick={() => setSelectedPaymentId(row.id)}
                    >
                      <td>{row.date || '—'}</td>
                      <td>{row.id}</td>
                      <td>{row.invoiceLabel || '—'}</td>
                      <td>{row.customerName}</td>
                      <td>{row.method}</td>
                      <td className="payment-amount-cell">
                        {formatMoney(row.amount)}
                      </td>
                      <td>
                        {row.invoiceStatus ? (
                          <PaymentStatus status={row.invoiceStatus} />
                        ) : (
                          <span className="badge badge-muted">Missing</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary payment-btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPaymentId(row.id);
                          }}
                        >
                          Details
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
      )}

      <PaymentDetailsModal
        payment={selectedPayment}
        invoices={invoices}
        customers={customers}
        payments={payments}
        isOpen={Boolean(selectedPayment)}
        onClose={() => setSelectedPaymentId(null)}
      />
    </div>
  );
}

export default TransactionHistory;
