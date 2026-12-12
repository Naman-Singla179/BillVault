import { getSupabaseClient } from './supabaseClient';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return client;
}

function throwIfError(error, action) {
  if (error) {
    throw new Error(error.message || `Failed to ${action}`);
  }
}

function parseMaybeNumericId(rawId) {
  if (rawId === null || rawId === undefined || rawId === '') return rawId;
  const str = String(rawId);
  if (/^\d+$/.test(str)) {
    const num = Number(str);
    if (Number.isSafeInteger(num)) return num;
  }
  return str;
}

// ── Mappers ────────────────────────────────────────────────────────────────

export function mapBusinessFromDb(row) {
  if (!row) return {};
  return {
    name: row.name || '',
    email: row.email || '',
    phone: row.phone || '',
    address: row.address || '',
    gstin: row.gstin || '',
    upiId: row.upi_id || '',
  };
}

export function mapBusinessToDb(userId, profile = {}, settings = null) {
  const row = {
    user_id: userId,
    name: profile.name || '',
    email: profile.email || '',
    phone: profile.phone || '',
    address: profile.address || '',
    gstin: profile.gstin || '',
    upi_id: profile.upiId || '',
    updated_at: new Date().toISOString(),
  };
  if (settings) {
    row.settings = settings;
  }
  return row;
}

export function mapCustomerFromDb(row) {
  return {
    id: parseMaybeNumericId(row.id),
    name: row.name || '',
    email: row.email || '',
    phone: row.phone || '',
    gstin: row.gstin || '',
    address: row.address || '',
  };
}

export function mapCustomerToDb(userId, customer) {
  return {
    user_id: userId,
    id: String(customer.id),
    name: customer.name || '',
    email: customer.email || '',
    phone: customer.phone || '',
    gstin: customer.gstin || '',
    address: customer.address || '',
  };
}

export function mapProductFromDb(row) {
  const sku = row.sku || row.id || '';
  return {
    id: row.id || sku,
    sku,
    name: row.name || '',
    type: row.type || 'Product',
    hsnSac: row.hsn_sac || '',
    price: Number(row.price ?? 0),
    gst: Number(row.gst ?? 18),
    category: row.category || 'General',
    stock: row.stock === null || row.stock === undefined ? null : Number(row.stock),
    description: row.description || '',
    status: row.status || 'Active',
  };
}

export function mapProductToDb(userId, product) {
  const id = String(product.id || product.sku || `PROD-${Date.now()}`);
  const stockVal =
    product.stock === null || product.stock === undefined || product.stock === ''
      ? null
      : Number(product.stock);

  return {
    user_id: userId,
    id,
    sku: String(product.sku || id),
    name: product.name || '',
    type: product.type || 'Product',
    hsn_sac: product.hsnSac || '',
    price: Number(product.price ?? 0),
    gst: Number(product.gst ?? 18),
    category: product.category || 'General',
    stock: Number.isFinite(stockVal) ? Math.trunc(stockVal) : null,
    description: product.description || '',
    status: product.status || 'Active',
  };
}

export function mapInvoiceFromDb(row) {
  return {
    id: String(row.id),
    customerId: parseMaybeNumericId(row.customer_id),
    customerName: row.customer_name || '',
    customerPhone: row.customer_phone || '',
    customerEmail: row.customer_email || '',
    customerAddress: row.customer_address || '',
    date: row.date || '',
    dueDate: row.due_date || '',
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    tax: Number(row.tax ?? 0),
    discount: Number(row.discount ?? 0),
    total: Number(row.total ?? 0),
    status: row.status || 'PENDING',
  };
}

export function mapInvoiceToDb(userId, invoice) {
  return {
    user_id: userId,
    id: String(invoice.id),
    customer_id: invoice.customerId !== undefined && invoice.customerId !== null ? String(invoice.customerId) : '',
    customer_name: invoice.customerName || '',
    customer_phone: invoice.customerPhone || '',
    customer_email: invoice.customerEmail || '',
    customer_address: invoice.customerAddress || '',
    date: invoice.date || '',
    due_date: invoice.dueDate || '',
    items: Array.isArray(invoice.items) ? invoice.items : [],
    subtotal: Number(invoice.subtotal ?? 0),
    tax: Number(invoice.tax ?? 0),
    discount: Number(invoice.discount ?? 0),
    total: Number(invoice.total ?? 0),
    status: invoice.status || 'PENDING',
  };
}

export function mapPaymentFromDb(row) {
  return {
    id: String(row.id),
    invoiceId: String(row.invoice_id),
    amount: Number(row.amount ?? 0),
    method: row.method || 'Cash',
    date: row.date || '',
    ...(row.reference ? { reference: row.reference } : {}),
    ...(row.note ? { note: row.note } : {}),
  };
}

export function mapPaymentToDb(userId, payment) {
  return {
    user_id: userId,
    id: String(payment.id),
    invoice_id: String(payment.invoiceId),
    amount: Number(payment.amount ?? 0),
    method: payment.method || 'Cash',
    date: payment.date || '',
    reference: payment.reference || '',
    note: payment.note || '',
  };
}

// ── REST Queries & Mutations ───────────────────────────────────────────────

export async function fetchWorkspaceData(userId) {
  const client = requireClient();

  const [bizRes, custRes, prodRes, invRes, payRes] = await Promise.all([
    client.from('business_profiles').select('*').eq('user_id', userId).maybeSingle(),
    client.from('customers').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    client.from('products').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    client.from('invoices').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    client.from('payments').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
  ]);

  throwIfError(bizRes.error, 'load business profile');
  throwIfError(custRes.error, 'load customers');
  throwIfError(prodRes.error, 'load products');
  throwIfError(invRes.error, 'load invoices');
  throwIfError(payRes.error, 'load payments');

  return {
    hasBusinessRow: Boolean(bizRes.data),
    businessProfile: mapBusinessFromDb(bizRes.data),
    settings: bizRes.data?.settings || null,
    customers: (custRes.data || []).map(mapCustomerFromDb),
    products: (prodRes.data || []).map(mapProductFromDb),
    invoices: (invRes.data || []).map(mapInvoiceFromDb),
    payments: (payRes.data || []).map(mapPaymentFromDb),
  };
}

export async function upsertBusinessProfileDb(userId, profile, settings = null) {
  const client = requireClient();
  const payload = mapBusinessToDb(userId, profile, settings);
  const { error } = await client
    .from('business_profiles')
    .upsert(payload, { onConflict: 'user_id' });
  throwIfError(error, 'save business profile');
}

export async function upsertCustomerDb(userId, customer) {
  const client = requireClient();
  const payload = mapCustomerToDb(userId, customer);
  const { error } = await client
    .from('customers')
    .upsert(payload, { onConflict: 'user_id,id' });
  throwIfError(error, 'save customer');
}

export async function deleteCustomerDb(userId, customerId) {
  const client = requireClient();
  const { error } = await client
    .from('customers')
    .delete()
    .eq('user_id', userId)
    .eq('id', String(customerId));
  throwIfError(error, 'delete customer');
}

export async function upsertProductDb(userId, product) {
  const client = requireClient();
  const payload = mapProductToDb(userId, product);
  const { error } = await client
    .from('products')
    .upsert(payload, { onConflict: 'user_id,id' });
  throwIfError(error, 'save product');
}

export async function updateProductWithIdChangeDb(userId, previousId, product) {
  const client = requireClient();
  if (String(previousId) !== String(product.id)) {
    const { error: delErr } = await client
      .from('products')
      .delete()
      .eq('user_id', userId)
      .eq('id', String(previousId));
    throwIfError(delErr, 'replace product SKU');
  }
  await upsertProductDb(userId, product);
}

export async function deleteProductDb(userId, productId) {
  const client = requireClient();
  const { error } = await client
    .from('products')
    .delete()
    .eq('user_id', userId)
    .eq('id', String(productId));
  throwIfError(error, 'delete product');
}

export async function upsertInvoiceDb(userId, invoice) {
  const client = requireClient();
  const payload = mapInvoiceToDb(userId, invoice);
  const { error } = await client
    .from('invoices')
    .upsert(payload, { onConflict: 'user_id,id' });
  throwIfError(error, 'save invoice');
}

export async function bulkUpsertInvoicesDb(userId, invoices) {
  if (!invoices || invoices.length === 0) return;
  const client = requireClient();
  const rows = invoices.map((inv) => mapInvoiceToDb(userId, inv));
  const { error } = await client
    .from('invoices')
    .upsert(rows, { onConflict: 'user_id,id' });
  throwIfError(error, 'sync invoice statuses');
}

export async function deleteInvoiceDb(userId, invoiceId) {
  const client = requireClient();
  const { error } = await client
    .from('invoices')
    .delete()
    .eq('user_id', userId)
    .eq('id', String(invoiceId));
  throwIfError(error, 'delete invoice');
}

export async function upsertPaymentDb(userId, payment) {
  const client = requireClient();
  const payload = mapPaymentToDb(userId, payment);
  const { error } = await client
    .from('payments')
    .upsert(payload, { onConflict: 'user_id,id' });
  throwIfError(error, 'record payment');
}

export async function deletePaymentDb(userId, paymentId) {
  const client = requireClient();
  const { error } = await client
    .from('payments')
    .delete()
    .eq('user_id', userId)
    .eq('id', String(paymentId));
  throwIfError(error, 'delete payment');
}

export async function seedDemoWorkspaceDb(userId, dataset) {
  const client = requireClient();
  const { business, settings, customers, products, invoices, payments } = dataset;

  await upsertBusinessProfileDb(userId, business, settings);

  if (customers?.length) {
    const { error } = await client
      .from('customers')
      .upsert(customers.map((c) => mapCustomerToDb(userId, c)), { onConflict: 'user_id,id' });
    throwIfError(error, 'seed demo customers');
  }
  if (products?.length) {
    const { error } = await client
      .from('products')
      .upsert(products.map((p) => mapProductToDb(userId, p)), { onConflict: 'user_id,id' });
    throwIfError(error, 'seed demo products');
  }
  if (invoices?.length) {
    const { error } = await client
      .from('invoices')
      .upsert(invoices.map((i) => mapInvoiceToDb(userId, i)), { onConflict: 'user_id,id' });
    throwIfError(error, 'seed demo invoices');
  }
  if (payments?.length) {
    const { error } = await client
      .from('payments')
      .upsert(payments.map((p) => mapPaymentToDb(userId, p)), { onConflict: 'user_id,id' });
    throwIfError(error, 'seed demo payments');
  }
}
