import { useState, useMemo } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import InvoicePreview from '../components/invoices/InvoicePreview';
import { INVOICE_TEMPLATES } from '../components/invoices/invoiceViewModel';
import { useApp } from '../context/AppContext';
import { CONSTRUCTION_DEMO_BUSINESS } from '../services/demoData';
import { formatInvoiceId } from '../utils/paymentUtils';

const FALLBACK_CONSTRUCTION_INVOICE = {
  id: 'INV-0001',
  number: 'INV-0001',
  date: '2026-09-05',
  dueDate: '2026-09-20',
  subtotal: 200000,
  tax: 18,
  discount: 5000,
  total: 231000,
  status: 'PAID',
};

const FALLBACK_CONSTRUCTION_ITEMS = [
  { id: 1, name: 'Fe-550D TMT Steel Rebars (12mm, Metric Ton)', quantity: 2, price: 62000, hsnSac: '7214', gst: 18 },
  { id: 2, name: 'UltraTech Super PPC Cement (50kg Bag)', quantity: 200, price: 380, hsnSac: '2523', gst: 28 },
];

const FALLBACK_CONSTRUCTION_CUSTOMER = {
  name: 'Skyline Heights Developers',
  email: 'projects@skylineheights.in',
  phone: '9814123456',
  address: 'Tower A, Skyline Enclave, VIP Road, Zirakpur, Punjab 140603',
};

function InvoicePreviewPage() {
  const { id: routeInvoiceId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { invoices = [], customers = [], businessProfile } = useApp();

  const [selectedId, setSelectedId] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('modern');

  const effectiveSelectedId = routeInvoiceId || selectedId || location.state?.invoiceId || invoices[0]?.id || '';

  const activeInvoice = useMemo(() => {
    return (
      invoices.find((inv) => String(inv.id) === String(effectiveSelectedId)) ||
      invoices[0] ||
      FALLBACK_CONSTRUCTION_INVOICE
    );
  }, [invoices, effectiveSelectedId]);

  const activeCustomer = useMemo(() => {
    if (!activeInvoice?.customerId) return FALLBACK_CONSTRUCTION_CUSTOMER;
    return (
      customers.find(
        (c) => String(c.id) === String(activeInvoice.customerId) || c.name === activeInvoice.customerId
      ) || {
        name: activeInvoice.customerName || 'Customer',
        phone: activeInvoice.customerPhone || '—',
        email: activeInvoice.customerEmail || '—',
        address: activeInvoice.customerAddress || '—',
      }
    );
  }, [activeInvoice, customers]);

  const activeBusiness = businessProfile?.name ? businessProfile : CONSTRUCTION_DEMO_BUSINESS;
  const activeItems = activeInvoice?.items?.length > 0
    ? activeInvoice.items
    : FALLBACK_CONSTRUCTION_ITEMS;

  function handleInvoiceSwitch(e) {
    const nextId = e.target.value;
    setSelectedId(nextId);
    navigate(`/invoice-preview/${encodeURIComponent(nextId)}`, { replace: true });
  }

  return (
    <div className="page">
      <div className="page-header no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <Link to="/invoices" style={{ color: 'rgb(217, 164, 65)', textDecoration: 'none', fontSize: '14px', display: 'inline-block', marginBottom: '8px' }}>
            ← Back to Invoices
          </Link>
          <h1 style={{ margin: 0 }}>Invoice Preview</h1>
          <p style={{ margin: '4px 0 0', color: 'rgb(154, 161, 175)' }}>
            Viewing invoice: <strong style={{ color: '#e9eaee' }}>{formatInvoiceId(activeInvoice.id || activeInvoice.number)}</strong>
          </p>
        </div>

        {invoices.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <label htmlFor="preview-select" style={{ fontSize: '13px', color: 'rgb(154, 161, 175)' }}>Switch Invoice:</label>
            <select
              id="preview-select"
              value={activeInvoice.id}
              onChange={handleInvoiceSwitch}
              style={{
                background: '#1a1f2c',
                color: '#e9eaee',
                border: '1px solid #333947',
                borderRadius: '6px',
                padding: '8px 12px',
                fontSize: '13px',
              }}
            >
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {formatInvoiceId(inv.id)} — {inv.customerName || inv.customerId || 'Customer'} (₹{Number(inv.total || 0).toLocaleString('en-IN')})
                </option>
              ))}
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
