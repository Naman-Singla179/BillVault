import { Link, useSearchParams } from 'react-router-dom';
import PaymentForm from '../../components/payment/PaymentForm';
import PaymentHistory from '../../components/payment/PaymentHistory';
import PaymentMethodChart from '../../components/payment/PaymentMethodChart';
import PaymentKpis from '../../components/payment/PaymentKpis';
import TransactionHistory from '../../components/payment/TransactionHistory';
import OutstandingBalances from '../../components/payment/OutstandingBalances';
import { useApp } from '../../context/AppContext';
import '../../components/payment/PaymentTracking.css';

function Payments() {
  const { payments: rawPayments, invoices, customers } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialInvoiceId =
    searchParams.get('invoiceId') ||
    searchParams.get('id') ||
    searchParams.get('invoice') ||
    '';

  const tabParam = (searchParams.get('tab') || '').toLowerCase();
  const activeTab =
    tabParam === 'transactions'
      ? 'transactions'
      : tabParam === 'outstanding'
        ? 'outstanding'
        : 'overview';

  // Most-recent-first, matching the original sorted order
  const payments = [...rawPayments].reverse();
  const displayedPayments = payments.slice(0, 5);

  function selectTab(nextTab) {
    if (nextTab === 'overview') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: nextTab });
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Payments</h1>
          <p>Record and track your incoming payments.</p>
        </div>
      </div>

      <div className="payment-tabs" role="tablist" aria-label="Payments sections">
        <button
          type="button"
          role="tab"
          id="tab-overview"
          aria-controls="panel-overview"
          aria-selected={activeTab === 'overview'}
          className={`payment-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => selectTab('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          role="tab"
          id="tab-transactions"
          aria-controls="panel-transactions"
          aria-selected={activeTab === 'transactions'}
          className={`payment-tab-btn ${activeTab === 'transactions' ? 'active' : ''}`}
          onClick={() => selectTab('transactions')}
        >
          Transactions
        </button>
        <button
          type="button"
          role="tab"
          id="tab-outstanding"
          aria-controls="panel-outstanding"
          aria-selected={activeTab === 'outstanding'}
          className={`payment-tab-btn ${activeTab === 'outstanding' ? 'active' : ''}`}
          onClick={() => selectTab('outstanding')}
        >
          Outstanding
        </button>
      </div>

      {activeTab === 'overview' && (
        <div role="tabpanel" id="panel-overview" aria-labelledby="tab-overview">
          <PaymentKpis payments={rawPayments} invoices={invoices} />

          <PaymentForm initialInvoiceId={initialInvoiceId} />

          <PaymentMethodChart />

          <section style={{ marginTop: '32px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '18px', margin: 0 }}>Recent Transactions</h2>
              {payments.length > 5 && (
                <Link to={{ search: '?tab=transactions' }} className="btn-link">
                  View More →
                </Link>
              )}
            </div>

            <PaymentHistory
              payments={displayedPayments}
              allPayments={rawPayments}
              invoices={invoices}
              customers={customers}
            />
          </section>
        </div>
      )}

      {activeTab === 'transactions' && (
        <div
          role="tabpanel"
          id="panel-transactions"
          aria-labelledby="tab-transactions"
        >
          <TransactionHistory />
        </div>
      )}

      {activeTab === 'outstanding' && (
        <div
          role="tabpanel"
          id="panel-outstanding"
          aria-labelledby="tab-outstanding"
        >
          <OutstandingBalances />
        </div>
      )}
    </div>
  );
}

export default Payments;
