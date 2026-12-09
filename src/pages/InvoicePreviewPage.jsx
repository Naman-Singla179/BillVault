import { useState, useEffect, useRef } from 'react'
import { useLocation, useSearchParams, Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import {
  CONSTRUCTION_DEMO_BUSINESS,
  CONSTRUCTION_DEMO_INVOICES,
  CONSTRUCTION_DEMO_CUSTOMERS,
} from '../services/demoData'
import {
  calculateTotalPaid,
  calculateRemaining,
  formatInvoiceId,
  resolveInvoiceCustomer,
} from '../utils/paymentUtils'
import { formatMoney } from '../utils/shareUtils'
import UpiQrCode from '../components/payment/UpiQrCode'
import '../components/invoices/InvoicePreview.css'
import './InvoicePreviewPage.css'

const FALLBACK_CONSTRUCTION_INVOICES = CONSTRUCTION_DEMO_INVOICES
const FALLBACK_CONSTRUCTION_CUSTOMERS = CONSTRUCTION_DEMO_CUSTOMERS

function InvoicePreviewPage() {
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { invoices = [], customers = [], payments = [], businessProfile } = useApp()

  const [manualSelectedId, setManualSelectedId] = useState(null)

  const queryInvoiceId = searchParams.get('invoiceId')
  const stateInvoiceId = location.state?.invoiceId
  const availableInvoices =
    invoices.length > 0 ? invoices : FALLBACK_CONSTRUCTION_INVOICES

  const effectiveSelectedId =
    manualSelectedId ||
    queryInvoiceId ||
    stateInvoiceId ||
    invoices[0]?.id ||
    FALLBACK_CONSTRUCTION_INVOICES[0].id

  const activeInvoice =
    availableInvoices.find(
      (inv) =>
        String(inv.id) === String(effectiveSelectedId) ||
        formatInvoiceId(inv.id) === formatInvoiceId(effectiveSelectedId)
    ) || availableInvoices[0]

  const customerPool =
    invoices.length > 0 ? customers : FALLBACK_CONSTRUCTION_CUSTOMERS
  const activeCustomer = resolveInvoiceCustomer(activeInvoice, customerPool)

  const activeBusiness =
    businessProfile && (businessProfile.name || businessProfile.upiId)
      ? businessProfile
      : CONSTRUCTION_DEMO_BUSINESS

  const activeItems =
    activeInvoice?.items && activeInvoice.items.length > 0
      ? activeInvoice.items
      : []

  const invoiceTotalNum = Number(activeInvoice?.total) || 0
  const paidAmount = calculateTotalPaid(payments, activeInvoice?.id)
  const remainingBalance = calculateRemaining(invoiceTotalNum, paidAmount)
  const qrAmount = remainingBalance > 0 ? remainingBalance : invoiceTotalNum

  const shouldAutoPrint =
    location.state?.autoPrint === true || searchParams.get('print') === '1'
  const printedRef = useRef(false)

  useEffect(() => {
    if (shouldAutoPrint && !printedRef.current) {
      printedRef.current = true
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print()
      }
    }
  }, [shouldAutoPrint])

  function handlePrint() {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print()
    }
  }

  const statusUpper = String(
    activeInvoice?.status || activeInvoice?.paymentStatus || 'PENDING'
  ).toUpperCase()
  let badgeClass = 'badge-warning'
  if (statusUpper === 'PAID') badgeClass = 'badge-success'
  else if (statusUpper === 'OVERDUE') badgeClass = 'badge-danger'
  else if (statusUpper === 'DRAFT') badgeClass = 'badge-muted'

  const subtotalFormatted =
    typeof activeInvoice?.subtotal === 'number'
      ? `₹${activeInvoice.subtotal.toLocaleString('en-IN')}`
      : (activeInvoice?.subtotal ?? '—')

  const taxFormatted =
    typeof activeInvoice?.tax === 'number'
      ? `${activeInvoice.tax}% (₹${Math.round(
          (Number(activeInvoice.subtotal || 0) * activeInvoice.tax) / 100
        ).toLocaleString('en-IN')})`
      : (activeInvoice?.tax ?? '—')

  const discountFormatted =
    typeof activeInvoice?.discount === 'number'
      ? `−₹${activeInvoice.discount.toLocaleString('en-IN')}`
      : (activeInvoice?.discount ?? '—')

  const totalFormatted =
    typeof activeInvoice?.total === 'number'
      ? `₹${activeInvoice.total.toLocaleString('en-IN')}`
      : (activeInvoice?.total ?? '—')

  const displayInvoiceId = formatInvoiceId(
    activeInvoice?.invoiceNumber || activeInvoice?.number || activeInvoice?.id || '—'
  )

  return (
    <div className="page">
      <div className="page-header invoice-preview-page-header">
        <div>
          <Link to="/invoices" className="invoice-preview-back-link">
            ← Back to Invoices
          </Link>
          <h1 style={{ margin: 0 }}>Invoice Preview</h1>
          <p className="invoice-preview-viewing">
            Viewing invoice: <strong>{displayInvoiceId}</strong>
          </p>
        </div>

        {availableInvoices.length > 1 && (
          <div className="invoice-preview-switcher">
            <label htmlFor="preview-select">Switch Invoice:</label>
            <select
              id="preview-select"
              value={activeInvoice?.id || ''}
              onChange={(e) => setManualSelectedId(e.target.value)}
            >
              {availableInvoices.map((inv) => {
                const resolvedName =
                  resolveInvoiceCustomer(inv, customerPool).name || 'Customer'
                return (
                  <option key={inv.id} value={inv.id}>
                    {formatInvoiceId(inv.id)} — {resolvedName} (₹
                    {Number(inv.total || 0).toLocaleString('en-IN')})
                  </option>
                )
              })}
            </select>
          </div>
        )}
      </div>

      <div className="invoice-preview-wrap">
        <div className="invoice-preview-toolbar">
          <button type="button" className="btn btn-primary" onClick={handlePrint}>
            Print / Save as PDF
          </button>
        </div>

        <div className="card invoice-preview">
          <header className="invoice-preview-header">
            <div className="invoice-preview-brand">
              <span className="invoice-preview-brand-mark">BV</span>
              <span>BillVault</span>
            </div>
            <div className="invoice-preview-meta">
              <h2>INVOICE</h2>
              <p>Invoice #{displayInvoiceId}</p>
              <p>Date: {activeInvoice?.date ?? '—'}</p>
              {activeInvoice?.dueDate && <p>Due Date: {activeInvoice.dueDate}</p>}
            </div>
          </header>

          <section className="invoice-preview-parties">
            <div>
              <span className="invoice-preview-label">From</span>
              <p className="invoice-preview-party-name">
                {activeBusiness?.name || 'Your Business Name'}
              </p>
              <p>{activeBusiness?.address || 'Business address'}</p>
              <p>{activeBusiness?.phone || '—'}</p>
              <p>{activeBusiness?.email || '—'}</p>
              {activeBusiness?.gstin && <p>GSTIN: {activeBusiness.gstin}</p>}
            </div>
            <div>
              <span className="invoice-preview-label">Bill To</span>
              <p className="invoice-preview-party-name">
                {activeCustomer.name || 'Customer Name'}
              </p>
              <p>{activeCustomer.address || 'Customer address'}</p>
              <p>{activeCustomer.phone || '—'}</p>
              <p>{activeCustomer.email || '—'}</p>
            </div>
          </section>

          <section className="invoice-preview-items">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th className="invoice-preview-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {activeItems.length > 0 ? (
                  activeItems.map((item, index) => {
                    const qty = Number(item.quantity) || 1
                    const priceNum = Number(item.price) || 0
                    const lineTotal = item.amount
                      ? typeof item.amount === 'number'
                        ? `₹${item.amount.toLocaleString('en-IN')}`
                        : item.amount
                      : `₹${(qty * priceNum).toLocaleString('en-IN')}`
                    const priceStr =
                      typeof item.price === 'number'
                        ? `₹${item.price.toLocaleString('en-IN')}`
                        : item.price || `₹${priceNum}`

                    return (
                      <tr key={item.id ?? index}>
                        <td>{item.name || item.description || 'Line Item'}</td>
                        <td>{qty}</td>
                        <td>{priceStr}</td>
                        <td className="invoice-preview-num">{lineTotal}</td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan="4" className="invoice-preview-empty">
                      No items added yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <section className="invoice-preview-summary">
            <div className="invoice-preview-summary-row">
              <span>Subtotal</span>
              <span>{subtotalFormatted}</span>
            </div>
            <div className="invoice-preview-summary-row">
              <span>GST Tax</span>
              <span>{taxFormatted}</span>
            </div>
            <div className="invoice-preview-summary-row">
              <span>Discount</span>
              <span>{discountFormatted}</span>
            </div>
            <div className="invoice-preview-summary-row invoice-preview-summary-total">
              <span>Total</span>
              <span>{totalFormatted}</span>
            </div>
            {paidAmount > 0 && paidAmount < invoiceTotalNum && (
              <>
                <div className="invoice-preview-summary-row">
                  <span>Paid</span>
                  <span>{formatMoney(paidAmount)}</span>
                </div>
                <div className="invoice-preview-summary-row invoice-preview-summary-balance">
                  <span>Balance Due</span>
                  <span>{formatMoney(remainingBalance)}</span>
                </div>
              </>
            )}
          </section>

          <footer className="invoice-preview-footer">
            <span className={`badge ${badgeClass}`}>{statusUpper}</span>
            <UpiQrCode
              amount={qrAmount}
              invoiceId={activeInvoice?.invoiceNumber || activeInvoice?.id}
              upiId={activeBusiness?.upiId}
              payeeName={activeBusiness?.name}
            />
            {activeBusiness?.upiId && (
              <p className="invoice-preview-upi">
                Pay via UPI: {activeBusiness.upiId}
              </p>
            )}
          </footer>
        </div>
      </div>
    </div>
  )
}

export default InvoicePreviewPage
