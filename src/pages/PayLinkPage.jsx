import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ErrorState from '../components/common/ErrorState';
import UpiQrCode from '../components/payment/UpiQrCode';
import { useToast } from '../context/ToastContext';
import { isValidUpiId, buildUpiLink, formatMoney } from '../utils/shareUtils';
import './PayLinkPage.css';

const AMOUNT_RE = /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;

function PayLinkPage() {
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const [copyFailed, setCopyFailed] = useState(false);

  const pa = (searchParams.get('pa') || '').trim();
  const pn = (searchParams.get('pn') || '').trim().slice(0, 60);
  const rawAm = (searchParams.get('am') || '').trim();
  const tn = (searchParams.get('tn') || '').trim().slice(0, 50);

  const numAm = Number(rawAm);
  const isPaValid = Boolean(pa) && isValidUpiId(pa);
  const isAmValid =
    Boolean(rawAm) &&
    AMOUNT_RE.test(rawAm) &&
    Number.isFinite(numAm) &&
    numAm > 0;

  let invalidReason = '';
  if (!isPaValid) {
    invalidReason = 'The recipient UPI ID in this link is missing or invalid.';
  } else if (!isAmValid) {
    invalidReason = 'The payment amount in this link is missing or invalid.';
  }

  const upiLink =
    !invalidReason
      ? buildUpiLink({
          upiId: pa,
          name: pn,
          amount: numAm,
          note: tn,
        })
      : null;

  if (invalidReason || !upiLink) {
    return (
      <div className="pay-link-page">
        <div className="pay-link-wrap">
          <div className="card pay-link-card">
            <ErrorState
              title="This payment link isn't valid"
              message={invalidReason || 'This payment request cannot be opened.'}
            />
          </div>
        </div>
      </div>
    );
  }

  const formattedAmount = formatMoney(numAm);

  async function handleCopyUpi() {
    try {
      await navigator.clipboard.writeText(pa);
      setCopyFailed(false);
      toast.success('UPI ID copied to clipboard');
    } catch {
      setCopyFailed(true);
      toast.error('Could not copy automatically — copy it manually below');
    }
  }

  return (
    <div className="pay-link-page">
      <div className="pay-link-wrap">
        <div className="card pay-link-card">
          <div className="pay-link-header">
            <span className="pay-link-brand">UPI Payment Request</span>
            <h1 className="pay-link-payee">{pn || 'Business'}</h1>
            {tn && <p className="pay-link-note">{tn}</p>}
          </div>

          <div className="pay-link-amount">{formattedAmount}</div>

          <div className="pay-link-primary-action">
            <a href={upiLink} className="btn btn-primary pay-link-pay-btn">
              Pay {formattedAmount} with UPI app
            </a>
            <p className="pay-link-hint">
              If nothing opens, copy the UPI ID and pay from your UPI app.
            </p>
          </div>

          <div className="pay-link-upi-box">
            <div className="pay-link-upi-meta">
              <span className="pay-link-upi-label">UPI ID</span>
              <span className="pay-link-upi-value">{pa}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary pay-link-copy-btn"
              onClick={handleCopyUpi}
            >
              Copy UPI ID
            </button>
          </div>

          {copyFailed && (
            <div className="pay-link-manual-copy">
              <p className="pay-link-manual-hint">
                Couldn&apos;t copy automatically — copy it manually:
              </p>
              <input
                type="text"
                readOnly
                value={pa}
                aria-label="UPI ID"
                className="pay-link-manual-input"
                onFocus={(e) => e.target.select()}
              />
            </div>
          )}

          <div className="pay-link-qr-section">
            <p className="pay-link-qr-hint">
              On a computer? Scan this with any UPI app on your phone.
            </p>
            <UpiQrCode
              amount={numAm}
              upiId={pa}
              payeeName={pn}
              note={tn}
              size={180}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default PayLinkPage;
