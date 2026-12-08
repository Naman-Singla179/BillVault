import UpiQrCode from '../../payment/UpiQrCode';

/**
 * Classic Formal invoice template with traditional ledger borders.
 */
function ClassicTemplate({ view }) {
  const { business, customer, items, totals, invoiceNumber, date, dueDate, status, badgeClass, invoiceId } = view;

  return (
    <article className="card invoice-preview invoice-tpl-classic" data-testid="invoice-template-classic">
      <header className="invoice-preview-header invoice-classic-header">
        <div>
          <div className="invoice-preview-brand">
            <span className="invoice-preview-brand-mark">BV</span>
            <span>{business.name}</span>
          </div>
          <p className="invoice-classic-sub">{business.address}</p>
          {business.gstin && <p className="invoice-classic-sub">GSTIN: {business.gstin}</p>}
        </div>
        <div className="invoice-preview-meta">
          <h2>INVOICE</h2>
          <p><strong>Invoice #:</strong> {invoiceNumber}</p>
          <p><strong>Date:</strong> {date}</p>
          {dueDate !== '—' && <p><strong>Due Date:</strong> {dueDate}</p>}
        </div>
      </header>

      <section className="invoice-preview-parties invoice-classic-parties">
        <div className="invoice-classic-party-box">
          <span className="invoice-preview-label">From</span>
          <p className="invoice-preview-party-name">{business.name}</p>
          <p>{business.address}</p>
          <p>Phone: {business.phone}</p>
          <p>Email: {business.email}</p>
          {business.gstin && <p>GSTIN: {business.gstin}</p>}
        </div>
        <div className="invoice-classic-party-box">
          <span className="invoice-preview-label">Bill To</span>
          <p className="invoice-preview-party-name">{customer.name}</p>
          <p>{customer.address}</p>
          <p>Phone: {customer.phone}</p>
          <p>Email: {customer.email}</p>
        </div>
      </section>

      <section className="invoice-preview-items">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Item Description</th>
              <th className="invoice-preview-num">Qty</th>
              <th className="invoice-preview-num">Unit Price</th>
              <th className="invoice-preview-num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.length > 0 ? (
              items.map((item, idx) => (
                <tr key={item.id}>
                  <td>{idx + 1}</td>
                  <td>{item.name}</td>
                  <td className="invoice-preview-num">{item.quantity}</td>
                  <td className="invoice-preview-num">{item.unitPriceFormatted}</td>
                  <td className="invoice-preview-num">{item.lineTotalFormatted}</td>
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

      <section className="invoice-preview-summary">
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
          <span>Grand Total</span>
          <span>{totals.totalFormatted}</span>
        </div>
        {totals.totalPaid > 0 && totals.remaining > 0 && (
          <>
            <div className="invoice-preview-summary-row">
              <span>Amount Paid</span>
              <span>{totals.totalPaidFormatted}</span>
            </div>
            <div className="invoice-preview-summary-row invoice-balance-due">
              <span>Balance Due</span>
              <span>{totals.remainingFormatted}</span>
            </div>
          </>
        )}
      </section>

      <footer className="invoice-preview-footer">
        <div>
          <span className={`badge ${badgeClass}`}>{status}</span>
          {business.upiId && <p className="invoice-preview-upi">Pay via UPI: {business.upiId}</p>}
        </div>
        {totals.remaining > 0 && <UpiQrCode amount={totals.remaining} invoiceId={invoiceId} size={130} />}
      </footer>
    </article>
  );
}

export default ClassicTemplate;
