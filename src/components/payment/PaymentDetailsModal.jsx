import { useState } from 'react';
import Modal from '../common/Modal';
import PaymentStatus from './PaymentStatus';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateTotalPaid,
  calculateRemaining,
  calculatePaymentStatus,
  formatInvoiceId,
  resolveInvoiceCustomer,
} from '../../utils/paymentUtils';
import { formatMoney } from '../../utils/shareUtils';
import './PaymentTracking.css';

function PaymentDetailsModal({
  payment,
  invoices = [],
  customers = [],
  payments = [],
  isOpen,
  onClose,
}) {
  const { deletePayment } = useApp();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!isOpen || !payment) {
    return null;
  }

  const invoice = invoices.find(
    (inv) => String(inv.id) === String(payment.invoiceId)
  );
  const customer = invoice ? resolveInvoiceCustomer(invoice, customers) : null;

  const paidSoFar = invoice ? calculateTotalPaid(payments, invoice.id) : 0;
  const remaining = invoice
    ? calculateRemaining(invoice.total, paidSoFar)
    : 0;
  const invoiceStatus = invoice
    ? calculatePaymentStatus(invoice, paidSoFar)
    : null;

  function handleCloseMain() {
    setConfirmOpen(false);
    onClose();
  }

  function handleConfirmDelete() {
    deletePayment(payment.id);
    setConfirmOpen(false);
    onClose();
    toast.success('Payment deleted');
  }

  return (
    <>
      <Modal
        isOpen={isOpen && !confirmOpen}
        onClose={handleCloseMain}
        title="Payment Details"
      >
        <div className="payment-details-grid">
          <div className="payment-details-section">
            <h3 className="payment-details-heading">Payment</h3>
            <div className="payment-details-row">
              <span className="payment-details-label">Payment ID</span>
              <strong>{payment.id}</strong>
            </div>
            <div className="payment-details-row">
              <span className="payment-details-label">Date</span>
              <span>{payment.date || '—'}</span>
            </div>
            <div className="payment-details-row">
              <span className="payment-details-label">Method</span>
              <span>{payment.method || 'Other'}</span>
            </div>
            <div className="payment-details-row">
              <span className="payment-details-label">Amount</span>
              <span className="payment-amount-cell">
                {formatMoney(payment.amount)}
              </span>
            </div>
          </div>

          <div className="payment-details-section">
            <h3 className="payment-details-heading">Invoice & Customer</h3>
            {invoice ? (
              <>
                <div className="payment-details-row">
                  <span className="payment-details-label">Invoice</span>
                  <strong>{formatInvoiceId(invoice.id)}</strong>
                </div>
                <div className="payment-details-row">
                  <span className="payment-details-label">Customer</span>
                  <span>{customer?.name || 'Unknown'}</span>
                </div>
                <div className="payment-details-row">
                  <span className="payment-details-label">Invoice Total</span>
                  <span>{formatMoney(invoice.total)}</span>
                </div>
                <div className="payment-details-row">
                  <span className="payment-details-label">Paid So Far</span>
                  <span>{formatMoney(paidSoFar)}</span>
                </div>
                <div className="payment-details-row">
                  <span className="payment-details-label">Remaining</span>
                  <span>{formatMoney(remaining)}</span>
                </div>
                <div className="payment-details-row">
                  <span className="payment-details-label">Status</span>
                  <PaymentStatus status={invoiceStatus} />
                </div>
              </>
            ) : (
              <p className="payment-details-missing">Invoice no longer exists</p>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleCloseMain}
          >
            Close
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => setConfirmOpen(true)}
          >
            Delete payment
          </button>
        </div>
      </Modal>

      <Modal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete payment?"
        onConfirm={handleConfirmDelete}
        confirmText="Confirm delete"
        cancelText="Cancel"
        danger
      >
        <p style={{ margin: 0, lineHeight: 1.55 }}>
          Delete this payment? The invoice balance and status will be recalculated.
          This can&apos;t be undone.
        </p>
      </Modal>
    </>
  );
}

export default PaymentDetailsModal;
