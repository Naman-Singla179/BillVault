import UpiQrCode from '../../payment/UpiQrCode';
import billvaultLogo from '../../../assets/billvault_logo.jpg';

/**
 * Modern Executive invoice template with gold accent band and highlighted summary.
 */
function ModernTemplate({ view }) {
  const { business, customer, items, totals, invoiceNumber, date, dueDate, status, badgeClass, invoiceId } = view;

  return (
    <article className="card invoice-preview invoice-tpl-modern" data-testid="invoice-template-modern">
      <div className="invoice-modern-accent-bar" />

      <header className="invoice-modern-header">
        <div className="invoice-modern-brand-block">
          <div className="invoice-preview-brand">
            <img src={billvaultLogo} alt="" aria-hidden="true" className="invoice-preview-brand-mark" />
            <span>BillVault</span>
          </div>
        </div>

        <div className="invoice-modern-meta-card">
          <div className="invoice-modern-doc-type">TAX INVOICE</div>
          <div className="invoice-modern-id">Invoice #{invoiceNumber}</div>
          <div className="invoice-modern-dates">
            <span>Date: {date}</span>
            {dueDate !== '—' && <span>Due Date: {dueDate}</span>}
          </div>
          <span className={`badge ${badgeClass}`}>{status}</span>
        </div>
      </header>

      <section className="invoice-modern-parties">
        <div className="invoice-modern-party-card">
          <span className="invoice-preview-label">From</span>
          <p className="invoice-preview-party-name">{business.name}</p>
          <p>{business.address}</p>
          <p>{business.phone}</p>
          <p>{business.email}</p>
          {business.gstin && <p>GSTIN: {business.gstin}</p>}
        </div>
        <div className="invoice-modern-party-card">
          <span className="invoice-preview-label">Bill To</span>
          <p className="invoice-preview-party-name">{customer.name}</p>
          <p>{customer.address}</p>
          <p>{customer.phone}</p>
          <p>{customer.email}</p>
        </div>
      </section>

      <section className="invoice-preview-items">
        <table>
          <thead>
            <tr>
              <th>Product / Service</th>
              <th className="invoice-preview-num">Qty</th>
              <th className="invoice-preview-num">Rate</th>
              <th className="invoice-preview-num">GST %</th>
              <th className="invoice-preview-num">Line Total</th>
            </tr>
          </thead>
          <tbody>
            {items.length > 0 ? (
              items.map((item) => (
                <tr key={item.id}>
                  <td className="invoice-modern-item-name">{item.name}</td>
                  <td className="invoice-preview-num">{item.quantity}</td>
                  <td className="invoice-preview-num">{item.unitPriceFormatted}</td>
                  <td className="invoice-preview-num">{item.gstRate}%</td>
                  <td className="invoice-preview-num"><strong>{item.lineTotalFormatted}</strong></td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" className="invoice-preview-empty">No items added yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <div className="invoice-modern-bottom">
        <div className="invoice-modern-payment-info">
          <span className="invoice-preview-label">Payment Details</span>
          {business.upiId && <p className="invoice-preview-upi">Pay via UPI: <strong>{business.upiId}</strong></p>}
          {totals.qrAmount > 0 && (
            <div className="invoice-modern-qr-wrap">
              <UpiQrCode
                amount={totals.qrAmount}
                invoiceId={invoiceId}
                upiId={business.upiId}
                payeeName={business.name}
                size={124}
              />
            </div>
          )}
        </div>

        <section className="invoice-modern-summary-box">
          <div className="invoice-preview-summary-row">
            <span>Subtotal</span>
            <span>{totals.subtotalFormatted}</span>
          </div>
          <div className="invoice-preview-summary-row">
            <span>GST ({totals.taxRate}%)</span>
            <span>{totals.taxFormatted}</span>
          </div>
          <div className="invoice-preview-summary-row">
            <span>Discount</span>
            <span>{totals.discountFormatted}</span>
          </div>
          <div className="invoice-preview-summary-row invoice-preview-summary-total">
            <span>Total</span>
            <span>{totals.totalFormatted}</span>
          </div>
          {totals.totalPaid > 0 && totals.remaining > 0 && (
            <>
              <div className="invoice-preview-summary-row">
                <span>Paid</span>
                <span>{totals.totalPaidFormatted}</span>
              </div>
              <div className="invoice-preview-summary-row invoice-balance-due">
                <span>Balance Due</span>
                <span>{totals.remainingFormatted}</span>
              </div>
            </>
          )}
        </section>
      </div>
    </article>
  );
}

export default ModernTemplate;
