import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { buildInvoiceViewModel } from './invoiceViewModel';
import ClassicTemplate from './templates/ClassicTemplate';
import ModernTemplate from './templates/ModernTemplate';
import CompactGstTemplate from './templates/CompactGstTemplate';
import './InvoicePreview.css';

const TEMPLATE_COMPONENTS = {
  classic: ClassicTemplate,
  modern: ModernTemplate,
  gst: CompactGstTemplate,
};

function InvoicePreview({
  business,
  customer,
  invoice,
  items,
  template = 'modern',
  payments: propPayments,
  products: propProducts,
}) {
  const { payments: ctxPayments, products: ctxProducts } = useApp();
  const payments = propPayments ?? ctxPayments;
  const products = propProducts ?? ctxProducts;

  const viewModel = useMemo(
    () =>
      buildInvoiceViewModel({
        business,
        customer,
        invoice,
        items,
        payments,
        products,
      }),
    [business, customer, invoice, items, payments, products]
  );

  const TemplateComponent = TEMPLATE_COMPONENTS[template] || ModernTemplate;

  function handlePrint() {
    window.print();
  }

  return (
    <div className="invoice-preview-wrap">
      <div className="invoice-preview-toolbar no-print">
        <button type="button" className="btn btn-primary" onClick={handlePrint}>
          Print / Save as PDF
        </button>
      </div>

      <TemplateComponent view={viewModel} />
    </div>
  );
}

export default InvoicePreview;
