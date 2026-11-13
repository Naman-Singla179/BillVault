import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  buildPaymentMessage,
  buildWhatsAppUrl,
  buildMailtoUrl,
  buildUpiLink,
  isValidEmail,
  normalizePhone,
} from '../../utils/shareUtils';
import { formatInvoiceId } from '../../utils/paymentUtils';
import './SharePaymentRequest.css';

function SharePaymentRequest({ invoiceId, amountDue, customer, dueDate }) {
  const { businessProfile } = useApp();
  const toast = useToast();

  const [copyFailed, setCopyFailed] = useState(false);

  // Render nothing if there is nothing to pay
  if (!amountDue || Number(amountDue) <= 0) return null;

  const businessName = businessProfile?.name || '';
  const upiId = (businessProfile?.upiId || '').trim();

  const upiLink = buildUpiLink({
    upiId,
    name: businessName,
    amount: amountDue,
    note: 'Invoice ' + (invoiceId || ''),
  });

  const message = buildPaymentMessage({
    customerName: customer?.name,
    invoiceId: formatInvoiceId(invoiceId),
    amountDue,
    dueDate,
    businessName,
    upiId: upiId || undefined,
    upiLink: upiLink || undefined,
  });

  const whatsAppHref = buildWhatsAppUrl(customer?.phone, message);

  const emailSubject = `Payment Request${invoiceId ? ' – Invoice ' + formatInvoiceId(invoiceId) : ''}`;
  const emailHref = buildMailtoUrl(customer?.email, emailSubject, message);

  const phoneInvalid = !normalizePhone(customer?.phone);
  const emailInvalid = !isValidEmail(customer?.email);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopyFailed(false);
      toast.success('Payment request copied to clipboard');
    } catch {
      setCopyFailed(true);
      toast.error('Could not copy automatically — copy from the box below');
    }
  }

  return (
    <div className="card share-request">
      <div className="share-request__title">Share Payment Request</div>

      <div className="share-request__preview">{message.split('\n')[0]}</div>

      <div className="share-request__actions">
        {/* WhatsApp */}
        <div className="share-request__action-group">
          <a
            href={whatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
          >
            WhatsApp
          </a>
          {phoneInvalid && (
            <span className="share-request__hint">No valid phone — pick a contact manually</span>
          )}
        </div>

        {/* Email */}
        <div className="share-request__action-group">
          <a href={emailHref} className="btn btn-secondary">
            Email
          </a>
          {emailInvalid && (
            <span className="share-request__hint">No valid email — fill recipient manually</span>
          )}
        </div>

        {/* Copy */}
        <button type="button" className="btn btn-secondary" onClick={handleCopy}>
          Copy Message
        </button>
      </div>

      {copyFailed && (
        <textarea
          readOnly
          className="share-request__fallback-textarea"
          value={message}
          aria-label="Payment request message"
        />
      )}
    </div>
  );
}

export default SharePaymentRequest;

