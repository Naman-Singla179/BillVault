import { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import InvoicePreview from '../components/invoices/InvoicePreview';
import { INVOICE_TEMPLATES } from '../components/invoices/invoiceViewModel';
import { useApp } from '../context/AppContext';
import {
  CONSTRUCTION_DEMO_BUSINESS,
  CONSTRUCTION_DEMO_INVOICES,
  CONSTRUCTION_DEMO_CUSTOMERS,
} from '../services/demoData';
import { formatInvoiceId, resolveInvoiceCustomer } from '../utils/paymentUtils';
import '../components/invoices/InvoicePreview.css';
import './InvoicePreviewPage.css';

function InvoicePreviewPage() {
  const { id: routeInvoiceId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { invoices = [], customers = [], businessProfile } = useApp();

  const [manualSelectedId, setManualSelectedId] = useState(null);
  const [selectedTemplate, setSelectedTemplate] = useState('modern');

  const queryInvoiceId = searchParams.get('invoiceId');
  const stateInvoiceId = location.state?.invoiceId;
  const availableInvoices = invoices.length > 0 ? invoices : CONSTRUCTION_DEMO_INVOICES;

  const effectiveSelectedId =
    manualSelectedId ||
    routeInvoiceId ||
    queryInvoiceId ||
    stateInvoiceId ||
    invoices[0]?.id ||
    CONSTRUCTION_DEMO_INVOICES[0].id;

  const activeInvoice = useMemo(() => {
    return (
      availableInvoices.find(
        (inv) =>
          String(inv.id) === String(effectiveSelectedId) ||
          formatInvoiceId(inv.id) === formatInvoiceId(effectiveSelectedId)
      ) || availableInvoices[0]
    );
  }, [availableInvoices, effectiveSelectedId]);

  const customerPool = useMemo(
    () => (invoices.length > 0 ? customers : CONSTRUCTION_DEMO_CUSTOMERS),
    [invoices.length, customers]
  );

  const activeCustomer = useMemo(
    () => resolveInvoiceCustomer(activeInvoice, customerPool),
    [activeInvoice, customerPool]
  );

  const activeBusiness =
    businessProfile && (businessProfile.name || businessProfile.upiId)
      ? businessProfile
      : CONSTRUCTION_DEMO_BUSINESS;

  const activeItems =
    activeInvoice?.items && activeInvoice.items.length > 0
      ? activeInvoice.items
      : [];

  const shouldAutoPrint =
    location.state?.autoPrint === true || searchParams.get('print') === '1';
  const printedRef = useRef(false);

  useEffect(() => {
    if (shouldAutoPrint && !printedRef.current) {
      printedRef.current = true;
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    }
  }, [shouldAutoPrint]);

  const displayInvoiceId = formatInvoiceId(
    activeInvoice?.invoiceNumber || activeInvoice?.number || activeInvoice?.id || '—'
  );

  function handleInvoiceSwitch(e) {
    const nextId = e.target.value;
    setManualSelectedId(nextId);
    if (routeInvoiceId) {
      navigate(`/invoice-preview/${encodeURIComponent(nextId)}`, { replace: true });
    }
  }

  return (
    <div className="page">
      <div className="page-header no-print invoice-preview-page-header">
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
              onChange={handleInvoiceSwitch}
            >
              {availableInvoices.map((inv) => {
                const resolvedName =
                  resolveInvoiceCustomer(inv, customerPool).name || 'Customer';
                return (
                  <option key={inv.id} value={inv.id}>
                    {formatInvoiceId(inv.id)} — {resolvedName} (₹
                    {Number(inv.total || 0).toLocaleString('en-IN')})
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Template Switcher */}
      <div className="template-selector-bar no-print" role="group" aria-label="Invoice Template Selector">
        {INVOICE_TEMPLATES.map((tpl) => {
          const isSelected = selectedTemplate === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              className={`template-choice-card ${isSelected ? 'active' : ''}`}
              onClick={() => setSelectedTemplate(tpl.id)}
              aria-pressed={isSelected}
            >
              <div className="template-choice-top">
                <span className="template-choice-name">{tpl.name}</span>
                {isSelected && <span className="template-choice-badge">Active</span>}
              </div>
              <span className="template-choice-desc">{tpl.description}</span>
            </button>
          );
        })}
      </div>

      <InvoicePreview
        business={activeBusiness}
        customer={activeCustomer}
        invoice={activeInvoice}
        items={activeItems}
        template={selectedTemplate}
      />
    </div>
  );
}

export default InvoicePreviewPage;
