import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  buildPaymentMessage,
  buildWhatsAppUrl,
  buildGmailComposeUrl,
  buildPayPageUrl,
  isValidEmail,
  normalizePhone,
} from '../../utils/shareUtils';
import { formatInvoiceId } from '../../utils/paymentUtils';
import './SharePaymentRequest.css';

function SharePaymentRequest({ invoice, invoiceId, amountDue, customer, dueDate }) {
  const { businessProfile } = useApp();
  const toast = useToast();

  const [copyFailed, setCopyFailed] = useState(false);

  // Render nothing if there is nothing to pay
  if (!amountDue || Number(amountDue) <= 0) return null;

  const resolvedInvoiceId = invoice?.id || invoiceId || '';
  const businessName = businessProfile?.name || '';
  const upiId = (businessProfile?.upiId || '').trim();

  const formattedInvoiceId = formatInvoiceId(resolvedInvoiceId);
  const payPageUrl = buildPayPageUrl({
    upiId,
    name: businessName,
    amount: amountDue,
    note: formattedInvoiceId ? `Invoice ${formattedInvoiceId}` : '',
  });

  const message = buildPaymentMessage({
    customerName: customer?.name,
    invoiceId: formattedInvoiceId,
    amountDue,
    dueDate,
    businessName,
    upiId: upiId || undefined,
    payPageUrl: payPageUrl || null,
  });

  const whatsAppHref = buildWhatsAppUrl(customer?.phone, message);

  const emailSubject = `Payment Request${resolvedInvoiceId ? ' – Invoice ' + formattedInvoiceId : ''}`;
  const gmailHref = buildGmailComposeUrl(customer?.email, emailSubject, message);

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

      {resolvedInvoiceId && (
        <div className="share-request__pdf-bar">
          <div className="share-request__pdf-actions">
            <Link
              to={`/invoice-preview?invoiceId=${encodeURIComponent(resolvedInvoiceId)}`}
              state={{ invoiceId: resolvedInvoiceId }}
              className="btn btn-secondary"
            >
              Preview Invoice PDF
            </Link>
            <Link
              to={`/invoice-preview?invoiceId=${encodeURIComponent(resolvedInvoiceId)}&print=1`}
              state={{ invoiceId: resolvedInvoiceId, autoPrint: true }}
              className="btn btn-secondary"
            >
              Download / Print Invoice PDF
            </Link>
          </div>
          <span className="share-request__hint">
            Save the Invoice PDF (with the UPI QR code inside) to attach and send on WhatsApp or Gmail.
          </span>
        </div>
      )}

      <div className="share-request__preview">
        {message.split('\n').map((line, index) => {
          if (!line) {
            return <div key={index} className="share-request__preview-spacer" />;
          }
          if (payPageUrl && line.startsWith('Pay here: ')) {
            return (
              <div key={index} className="share-request__preview-line">
                {'Pay here: '}
                <a
                  href={payPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="share-request__pay-link"
                >
                  {payPageUrl}
                </a>
              </div>
            );
          }
          return (
            <div key={index} className="share-request__preview-line">
              {line}
            </div>
          );
        })}
      </div>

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

        {/* Gmail */}
        <div className="share-request__action-group">
          <a
            href={gmailHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
          >
            Gmail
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

