import { calculateTotalPaid, calculatePaymentStatus, formatInvoiceId } from '../../utils/paymentUtils';
import PaymentStatus from './PaymentStatus';

function PaymentCard({ payment, invoice, customer, isLast, allPayments }) {
  const custName = customer ? customer.name : (invoice?.customerName || invoice?.customerId || "Unknown");
  const totalPaid = calculateTotalPaid(allPayments, payment.invoiceId);
  const status = calculatePaymentStatus(invoice || {}, totalPaid);

  return (
    <tr style={{ borderBottom: isLast ? 'none' : '1px solid #dce9ee' }}>
      <td style={{ padding: '16px 20px', color: '#0f2433' }}>{payment.id}</td>
      <td style={{ padding: '16px 20px', color: '#13547a', fontWeight: 600 }}>{formatInvoiceId(payment.invoiceId)}</td>
      <td style={{ padding: '16px 20px', color: '#0f2433' }}>{custName}</td>
      <td style={{ padding: '16px 20px', color: '#4a6274' }}>{payment.date || '—'}</td>
      <td style={{ padding: '16px 20px', color: '#0f2433' }}>{payment.method}</td>
      <td style={{ padding: '16px 20px', color: '#158058', fontWeight: 600 }}>₹{Number(payment.amount).toFixed(2)}</td>
      <td style={{ padding: '16px 20px' }}><PaymentStatus status={status} /></td>
    </tr>
  );
}

export default PaymentCard;