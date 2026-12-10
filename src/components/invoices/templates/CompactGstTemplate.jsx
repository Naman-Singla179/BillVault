import UpiQrCode from '../../payment/UpiQrCode';

/**
 * Compact GST Tax Invoice template with HSN/SAC codes and CGST/SGST breakdown.
 */
function CompactGstTemplate({ view }) {
  const { business, customer, items, totals, invoiceNumber, date, dueDate, status, badgeClass, invoiceId } = view;

  return (
    <article className="card invoice-preview invoice-tpl-gst" data-testid="invoice-template-gst">
      <div className="invoice-gst-banner">
        <div>
          <span className="invoice-gst-tag">GST TAX INVOICE</span>
          <h2 className="invoice-gst-company">{business.name}</h2>
          <p className="invoice-gst-sub">{business.address}</p>
          <p className="invoice-gst-sub">
            {business.gstin ? `GSTIN: ${business.gstin}` : 'GSTIN: Not Provided'} • Ph: {business.phone}
          </p>
        </div>
        <div className="invoice-gst-meta-box">
          <div><span>Invoice No</span><strong>Invoice #{invoiceNumber}</strong></div>
          <div><span>Invoice Date</span><strong>{date}</strong></div>
          <div><span>Due Date</span><strong>{dueDate}</strong></div>
          <div>
            <span>Status</span>
            <span className={`badge ${badgeClass}`}>{status}</span>
          </div>
        </div>
      </div>

      <section className="invoice-gst-recipient">
        <div>
          <span className="invoice-preview-label">Recipient / Bill To</span>
          <p className="invoice-preview-party-name">{customer.name}</p>
          <p>{customer.address}</p>
        </div>
        <div className="invoice-gst-recipient-contact">
          <p><strong>Email:</strong> {customer.email}</p>
          <p><strong>Phone:</strong> {customer.phone}</p>
          {customer.gstin && <p><strong>Buyer GSTIN:</strong> {customer.gstin}</p>}
        </div>
      </section>

      <section className="invoice-preview-items">
        <table className="invoice-gst-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Item / Description</th>
              <th>HSN/SAC</th>
              <th className="invoice-preview-num">Qty</th>
              <th className="invoice-preview-num">Rate</th>
              <th className="invoice-preview-num">Tax %</th>
              <th className="invoice-preview-num">Taxable Amt</th>
            </tr>
          </thead>
          <tbody>
            {items.length > 0 ? (
              items.map((item, idx) => (
                <tr key={item.id}>
                  <td>{idx + 1}</td>
                  <td>{item.name}</td>
                  <td className="invoice-gst-hsn">{item.hsnSac}</td>
                  <td className="invoice-preview-num">{item.quantity}</td>
                  <td className="invoice-preview-num">{item.unitPriceFormatted}</td>
                  <td className="invoice-preview-num">{item.gstRate}%</td>
                  <td className="invoice-preview-num">{item.lineTotalFormatted}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7" className="invoice-preview-empty">No items added yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <div className="invoice-gst-footer-grid">
        <div className="invoice-gst-tax-split">
          <span className="invoice-preview-label">Tax Summary (CGST + SGST)</span>
          <div className="invoice-gst-tax-row">
            <span>Taxable Value</span>
            <span>{totals.subtotalFormatted}</span>
          </div>
          <div className="invoice-gst-tax-row">
            <span>CGST ({totals.cgstRate}%)</span>
            <span>{totals.cgstAmountFormatted}</span>
          </div>
          <div className="invoice-gst-tax-row">
            <span>SGST ({totals.sgstRate}%)</span>
            <span>{totals.sgstAmountFormatted}</span>
          </div>
          {business.upiId && (
            <p className="invoice-preview-upi" style={{ marginTop: '10px' }}>
              Pay via UPI: <strong>{business.upiId}</strong>
            </p>
          )}
          {totals.qrAmount > 0 && (
            <div style={{ marginTop: '10px' }}>
              <UpiQrCode
                amount={totals.qrAmount}
                invoiceId={invoiceId}
                upiId={business.upiId}
                payeeName={business.name}
                size={110}
              />
            </div>
          )}
        </div>

        <div className="invoice-gst-totals-col">
          <div className="invoice-preview-summary-row">
            <span>Taxable Subtotal</span>
            <span>{totals.subtotalFormatted}</span>
          </div>
          <div className="invoice-preview-summary-row">
            <span>Total GST ({totals.taxRate}%)</span>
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
          <div className="invoice-gst-signatory">
            <span>For {business.name}</span>
            <small>Authorized Signatory</small>
          </div>
        </div>
      </div>
    </article>
  );
}

export default CompactGstTemplate;
