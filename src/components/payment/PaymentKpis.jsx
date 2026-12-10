import { getPaymentAnalytics } from '../../utils/paymentTracking';
import { formatMoney } from '../../utils/shareUtils';
import './PaymentTracking.css';

function PaymentKpis({ payments = [], invoices = [], today }) {
  const analytics = getPaymentAnalytics(payments, invoices, today);

  const hasPayments = analytics.paymentCount > 0;
  const hasBilled = analytics.totalBilled > 0;

  let changeText = '— vs last month';
  let changeClass = 'payment-kpi-sub';
  if (analytics.changePercent !== null) {
    const sign = analytics.changePercent > 0 ? '+' : '';
    changeText = `${sign}${analytics.changePercent}% vs last month`;
    if (analytics.changePercent > 0) {
      changeClass = 'payment-kpi-sub payment-kpi-delta-pos';
    } else if (analytics.changePercent < 0) {
      changeClass = 'payment-kpi-sub payment-kpi-delta-neg';
    }
  }

  return (
    <section className="payment-kpi-grid" aria-label="Payment KPIs">
      <div className="card payment-kpi-card">
        <span className="payment-kpi-label">Collected this month</span>
        <div className="payment-kpi-value">
          {hasPayments ? formatMoney(analytics.collectedThisMonth) : '—'}
        </div>
        <span className={changeClass}>{changeText}</span>
      </div>

      <div className="card payment-kpi-card">
        <span className="payment-kpi-label">Average payment</span>
        <div className="payment-kpi-value">
          {hasPayments ? formatMoney(analytics.averagePayment) : '—'}
        </div>
        <span className="payment-kpi-sub">
          {hasPayments
            ? `${analytics.paymentCount} payment${analytics.paymentCount === 1 ? '' : 's'}`
            : 'No payments recorded'}
        </span>
      </div>

      <div className="card payment-kpi-card">
        <span className="payment-kpi-label">Collection rate</span>
        <div className="payment-kpi-value">
          {hasBilled ? `${analytics.collectionRate}%` : '—'}
        </div>
        <span className="payment-kpi-sub">
          {hasBilled
            ? `${formatMoney(analytics.totalCollected)} of ${formatMoney(analytics.totalBilled)}`
            : 'No billed invoices'}
        </span>
      </div>

      <div className="card payment-kpi-card">
        <span className="payment-kpi-label">Average days to pay</span>
        <div className="payment-kpi-value">
          {analytics.averageDaysToPay !== null
            ? `${analytics.averageDaysToPay} days`
            : '—'}
        </div>
        <span className="payment-kpi-sub">
          {analytics.averageDaysToPay !== null
            ? 'Invoice date to payment'
            : 'No dated invoices paid'}
        </span>
      </div>
    </section>
  );
}

export default PaymentKpis;
