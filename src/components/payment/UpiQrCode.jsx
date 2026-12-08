import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { isValidUpiId, buildUpiLink } from '../../utils/shareUtils';
import './UpiQrCode.css';

function UpiQrCode({
  amount,
  invoiceId,
  note,
  upiId: propUpiId,
  payeeName: propPayeeName,
  size = 200,
}) {
  const { businessProfile } = useApp();

  const upiId = (
    propUpiId !== undefined ? propUpiId || '' : businessProfile?.upiId || ''
  ).trim();
  const businessName = (
    propPayeeName !== undefined ? propPayeeName || '' : businessProfile?.name || ''
  ).trim();
  const qrNote =
    note !== undefined ? String(note || '') : 'Invoice ' + (invoiceId || '');

  const numAmount = Number(amount);
  const isAmountValid =
    amount !== '' &&
    amount !== null &&
    amount !== undefined &&
    !isNaN(numAmount) &&
    numAmount > 0;

  const [qrUrl, setQrUrl] = useState('');
  const [qrKey, setQrKey] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const timeoutRef = useRef(null);

  // Track going back online
  useEffect(() => {
    function handleOnline() {
      setIsOffline(false);
      // Trigger a fresh load attempt when connectivity is restored
      setHasError(false);
      setIsLoaded(false);
      setRetryCount((c) => c + 1);
    }
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  const currentKey = isAmountValid && upiId
    ? `${numAmount.toFixed(2)}_${qrNote}_${upiId}_${businessName}_${size}_${retryCount}`
    : '';

  // Create the QR code URL
  useEffect(() => {
    if (!upiId || !isAmountValid || isOffline) return;

    const timer = setTimeout(() => {
      const paymentLink = buildUpiLink({
        upiId,
        name: businessName,
        amount: numAmount,
        note: qrNote,
      });

      if (!paymentLink) {
        setHasError(true);
        setIsLoaded(false);
        return;
      }

      let url =
        `https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(paymentLink)}` +
        `&size=${size}x${size}&margin=10`;

      if (retryCount > 0) {
        url += `&retry=${retryCount}`;
      }

      setQrUrl(url);
      setQrKey(currentKey);
      setIsLoaded(false);
      setHasError(false);
    }, 500);

    return () => clearTimeout(timer);
  }, [
    upiId,
    businessName,
    numAmount,
    isAmountValid,
    qrNote,
    size,
    retryCount,
    currentKey,
    isOffline,
  ]);

  // Show an error if the QR code takes too long to load
  useEffect(() => {
    if (!qrUrl) return;

    timeoutRef.current = setTimeout(() => {
      setHasError(true);
      setIsLoaded(false);
    }, 10000);

    return () => clearTimeout(timeoutRef.current);
  }, [qrUrl]);

  function handleImageLoad() {
    clearTimeout(timeoutRef.current);
    setIsLoaded(true);
    setHasError(false);
  }

  function handleImageError() {
    clearTimeout(timeoutRef.current);
    setHasError(true);
    setIsLoaded(false);
  }

  function handleRetry() {
    clearTimeout(timeoutRef.current);
    setRetryCount(retryCount + 1);
    setIsLoaded(false);
    setHasError(false);
  }

  // Check whether the business has saved a UPI ID
  if (!upiId) {
    return (
      <div className="upi-qr-empty empty-state">
        <p>
          Add your UPI ID in{' '}
          <Link to="/business-profile">Business Profile</Link>
          {' '}to show a payment QR
        </p>
      </div>
    );
  }

  // Check whether the UPI ID is valid
  if (!isValidUpiId(upiId)) {
    return (
      <div className="upi-qr-empty empty-state">
        <p>
          That UPI ID doesn&apos;t look valid. Update it in{' '}
          <Link to="/business-profile">Business Profile</Link>.
        </p>
      </div>
    );
  }

  // Check whether there is a valid amount to pay
  if (!isAmountValid) {
    return (
      <div className="upi-qr-empty empty-state">
        <p>No amount due</p>
      </div>
    );
  }

  const isLoading = qrKey !== currentKey || (!isLoaded && !hasError);

  // Offline takes priority over all other states — show immediately from isOffline
  if (isOffline) {
    return (
      <div className="upi-qr-error" style={{ width: size }}>
        <p>You&apos;re offline. Connect to the internet to show the QR code.</p>
      </div>
    );
  }

  return (
    <div className="upi-qr-container">
      {hasError ? (
        <div className="upi-qr-error" style={{ width: size }}>
          <p>Couldn&apos;t load the QR code. Check your internet connection.</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRetry}
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="upi-qr-box">
          {isLoading && (
            <div
              className="upi-qr-placeholder"
              style={{ width: size, height: size }}
            >
              <div className="upi-qr-spinner" />
            </div>
          )}

          {qrUrl && qrKey === currentKey && (
            <img
              src={qrUrl}
              alt={`UPI payment QR code for ₹${numAmount.toFixed(2)}`}
              width={size}
              height={size}
              className={`upi-qr-image ${
                isLoaded && !isLoading ? 'visible' : 'hidden'
              }`}
              onLoad={handleImageLoad}
              onError={handleImageError}
            />
          )}
        </div>
      )}

      {isLoaded && !isLoading && !hasError && (
        <div className="upi-qr-caption">
          {businessName && (
            <div className="upi-qr-caption-name">{businessName}</div>
          )}
          <div className="upi-qr-caption-upi">{upiId}</div>
          <div className="upi-qr-caption-amount">
            Pay ₹{numAmount.toFixed(2)}
          </div>
        </div>
      )}
    </div>
  );
}

export default UpiQrCode;
