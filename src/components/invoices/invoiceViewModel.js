import {
  calculateTotalPaid,
  calculateRemaining,
  formatInvoiceId,
  resolveInvoiceCustomer,
} from '../../utils/paymentUtils';
import { formatMoney } from '../../utils/shareUtils';
import {
  formatINR,
  parseNumericAmount,
  calculateLineItemTotal,
  resolveInvoiceStatus,
  roundCurrency,
} from '../../utils/invoiceUtils';

export const INVOICE_TEMPLATES = [
  {
    id: 'classic',
    name: 'Classic Formal',
    description: 'Traditional bordered layout with clear billing sections',
  },
  {
    id: 'modern',
    name: 'Modern Executive',
    description: 'Gold-accented header, clean cards, and bold total highlight',
  },
  {
    id: 'gst',
    name: 'Compact GST Tax',
    description: 'Includes HSN/SAC codes and CGST / SGST tax breakdown',
  },
];

/**
 * Normalizes invoice, business, customer, line items, and payment totals
 * so all invoice templates share identical calculations.
 */
export function buildInvoiceViewModel({
  business = {},
  customer = {},
  invoice = {},
  items = [],
  payments = [],
  products = [],
}) {
  const rawInvoiceId = invoice?.invoiceNumber || invoice?.number || invoice?.id || '';
  const invoiceId = invoice?.id || invoice?.number || '';
  const invoiceNumber = formatInvoiceId(rawInvoiceId || '—');
  const status = resolveInvoiceStatus(invoice, payments);

  let badgeClass = 'badge-warning';
  if (status === 'PAID') badgeClass = 'badge-success';
  else if (status === 'OVERDUE') badgeClass = 'badge-danger';
  else if (status === 'DRAFT') badgeClass = 'badge-muted';

  const safeItems = Array.isArray(items) ? items : [];
  const safeProducts = Array.isArray(products) ? products : [];

  const enrichedItems = safeItems.map((item, idx) => {
    const qty = Number(item.quantity) || 1;
    const itemName = item.name || item.description || 'Line Item';
    const matchedProduct = safeProducts.find(
      (p) =>
        (item.productId && String(p.id) === String(item.productId)) ||
        (p.name && p.name.toLowerCase() === itemName.toLowerCase())
    );
    const unitPrice = item.price !== undefined && item.price !== null
      ? parseNumericAmount(item.price)
      : (matchedProduct ? parseNumericAmount(matchedProduct.price) : 0);
    const lineTotal = calculateLineItemTotal({ ...item, quantity: qty, price: unitPrice });

    return {
      id: item.id ?? idx,
      name: itemName,
      hsnSac: item.hsnSac || matchedProduct?.hsnSac || '—',
      gstRate: item.gst !== undefined ? Number(item.gst) : (matchedProduct?.gst ?? Number(invoice?.tax || 0)),
      quantity: qty,
      unitPrice,
      unitPriceFormatted: formatINR(unitPrice),
      lineTotal,
      lineTotalFormatted: formatINR(lineTotal),
    };
  });

  const computedSubtotal = roundCurrency(
    enrichedItems.reduce((sum, row) => sum + row.lineTotal, 0)
  );
  const rawSubtotal = invoice?.subtotal !== undefined && invoice?.subtotal !== null
    ? parseNumericAmount(invoice.subtotal)
    : computedSubtotal;

  const taxRate = Math.max(0, parseNumericAmount(invoice?.tax));
  const taxAmount = roundCurrency((rawSubtotal * taxRate) / 100);
  const discountAmount = Math.max(0, parseNumericAmount(invoice?.discount));
  const rawTotal = invoice?.total !== undefined && invoice?.total !== null
    ? parseNumericAmount(invoice.total)
    : Math.max(0, roundCurrency(rawSubtotal + taxAmount - discountAmount));

  const totalPaid = roundCurrency(calculateTotalPaid(payments, invoiceId));
  const remaining = calculateRemaining(rawTotal, totalPaid);
  const qrAmount = remaining > 0 ? remaining : rawTotal;

  const halfTaxRate = roundCurrency(taxRate / 2);
  const halfTaxAmount = roundCurrency(taxAmount / 2);

  const resolvedCustomer = customer?.name
    ? customer
    : resolveInvoiceCustomer(invoice, customer ? [customer] : []);

  return {
    invoiceId: rawInvoiceId,
    invoiceNumber,
    date: invoice?.date || '—',
    dueDate: invoice?.dueDate || '—',
    status,
    badgeClass,
    business: {
      name: business?.name || 'Your Business Name',
      address: business?.address || 'Business address',
      phone: business?.phone || '—',
      email: business?.email || '—',
      gstin: business?.gstin || '',
      upiId: business?.upiId || '',
    },
    customer: {
      name: resolvedCustomer?.name || invoice?.customerName || 'Customer Name',
      address: resolvedCustomer?.address || invoice?.customerAddress || 'Customer address',
      phone: resolvedCustomer?.phone || invoice?.customerPhone || '—',
      email: resolvedCustomer?.email || invoice?.customerEmail || '—',
      gstin: customer?.gstin || invoice?.customerGstin || '',
    },
    items: enrichedItems,
    totals: {
      subtotal: rawSubtotal,
      subtotalFormatted: formatINR(rawSubtotal),
      taxRate,
      taxAmount,
      taxFormatted: `${taxRate}% (${formatINR(taxAmount)})`,
      cgstRate: halfTaxRate,
      sgstRate: halfTaxRate,
      cgstAmountFormatted: formatINR(halfTaxAmount),
      sgstAmountFormatted: formatINR(halfTaxAmount),
      discountAmount,
      discountFormatted: `−${formatINR(discountAmount)}`,
      total: rawTotal,
      totalFormatted: formatINR(rawTotal),
      totalPaid,
      totalPaidFormatted: formatMoney(totalPaid),
      remaining,
      remainingFormatted: formatMoney(remaining),
      qrAmount,
    },
  };
}
