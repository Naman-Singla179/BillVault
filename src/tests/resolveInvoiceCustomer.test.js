import { resolveInvoiceCustomer } from '../utils/paymentUtils';

const CUSTOMERS = [
  {
    id: 'C-1',
    name: 'Riya Sharma',
    phone: '9876543210',
    email: 'riya@example.com',
    address: '12 MG Road, Patiala',
  },
  {
    id: 102,
    name: 'Apex Hardware',
    phone: '9988776655',
    email: 'accounts@apex.example',
    address: 'Plot 8, Industrial Area',
  },
  {
    id: 'C-PARTIAL',
    name: 'Partial Profile Co',
    phone: '',
    email: 'info@partial.example',
    address: '   ',
  },
  {
    id: 'C-BLANK-NAME',
    name: '',
    phone: '9123456789',
    email: '',
    address: '',
  },
];

describe('resolveInvoiceCustomer', () => {
  test('resolves customer by id (including numeric record ids compared as strings)', () => {
    const byStringId = resolveInvoiceCustomer(
      { id: 'INV-1', customerId: 'C-1' },
      CUSTOMERS
    );
    expect(byStringId).toEqual({
      name: 'Riya Sharma',
      phone: '9876543210',
      email: 'riya@example.com',
      address: '12 MG Road, Patiala',
    });

    const byNumericId = resolveInvoiceCustomer(
      { id: 'INV-2', customerId: '102' },
      CUSTOMERS
    );
    expect(byNumericId).toEqual({
      name: 'Apex Hardware',
      phone: '9988776655',
      email: 'accounts@apex.example',
      address: 'Plot 8, Industrial Area',
    });
  });

  test('resolves customer by name when invoice.customerId holds the name (trimmed, case-insensitive)', () => {
    const resolved = resolveInvoiceCustomer(
      { id: 'INV-3', customerId: '  riya sharma  ' },
      CUSTOMERS
    );
    expect(resolved).toEqual({
      name: 'Riya Sharma',
      phone: '9876543210',
      email: 'riya@example.com',
      address: '12 MG Road, Patiala',
    });
  });

  test('prefers id match over name match when a record matches by id', () => {
    const records = [
      { id: '102', name: 'By Id Customer', phone: '9000000001', email: 'id@ex.com', address: 'Id St' },
      { id: 'OTHER', name: '102', phone: '9000000002', email: 'name@ex.com', address: 'Name St' },
    ];
    const resolved = resolveInvoiceCustomer({ customerId: '102' }, records);
    expect(resolved.name).toBe('By Id Customer');
    expect(resolved.phone).toBe('9000000001');
  });

  test('falls back per field to invoice fields (customerName, customerPhone, customerEmail, customerAddress)', () => {
    // No matching customer record at all — falls back to invoice's own fields
    const onlyInvoice = resolveInvoiceCustomer(
      {
        id: 'INV-4',
        customerId: '',
        customerName: 'Metro Builders',
        customerPhone: '9811122233',
        customerEmail: 'pay@metro.example',
        customerAddress: 'Sector 17',
      },
      CUSTOMERS
    );
    expect(onlyInvoice).toEqual({
      name: 'Metro Builders',
      phone: '9811122233',
      email: 'pay@metro.example',
      address: 'Sector 17',
    });

    // Matched record has empty phone & whitespace address — only missing fields fall back
    const hybrid = resolveInvoiceCustomer(
      {
        id: 'INV-5',
        customerId: 'C-PARTIAL',
        customerName: 'Ignored Invoice Name',
        customerPhone: '9876500000',
        customerEmail: 'ignored@invoice.example',
        customerAddress: 'Invoice Fallback Address',
      },
      CUSTOMERS
    );
    expect(hybrid).toEqual({
      name: 'Partial Profile Co',
      phone: '9876500000',
      email: 'info@partial.example',
      address: 'Invoice Fallback Address',
    });
  });

  test('uses raw invoice.customerId as name when it is a typed name not matching any customer', () => {
    const typedWithContact = resolveInvoiceCustomer(
      {
        id: 'INV-6',
        customerId: 'Surya Traders',
        customerPhone: '9876543210',
        customerEmail: 'accounts@surya.example',
        customerAddress: 'Shop 4',
      },
      CUSTOMERS
    );
    expect(typedWithContact).toEqual({
      name: 'Surya Traders',
      phone: '9876543210',
      email: 'accounts@surya.example',
      address: 'Shop 4',
    });

    const typedNameOnly = resolveInvoiceCustomer(
      { id: 'INV-7', customerId: 'Walk-in Client' },
      CUSTOMERS
    );
    expect(typedNameOnly).toEqual({
      name: 'Walk-in Client',
      phone: '',
      email: '',
      address: '',
    });
  });

  test('returns empty strings when nothing is known or customerId is purely numeric', () => {
    expect(resolveInvoiceCustomer(null, CUSTOMERS)).toEqual({
      name: '',
      phone: '',
      email: '',
      address: '',
    });

    expect(resolveInvoiceCustomer({}, CUSTOMERS)).toEqual({
      name: '',
      phone: '',
      email: '',
      address: '',
    });

    // Purely numeric id of a deleted customer must not become a display name
    expect(
      resolveInvoiceCustomer({ id: 'INV-8', customerId: '1730123456789' }, CUSTOMERS)
    ).toEqual({
      name: '',
      phone: '',
      email: '',
      address: '',
    });

    // Matched customer id whose record has no name must not leak the raw customerId as name
    expect(
      resolveInvoiceCustomer({ id: 'INV-9', customerId: 'C-BLANK-NAME' }, CUSTOMERS)
    ).toEqual({
      name: '',
      phone: '9123456789',
      email: '',
      address: '',
    });
  });
});
