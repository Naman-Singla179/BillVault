import { Route, Routes } from 'react-router-dom';
import { screen, fireEvent } from '@testing-library/react';
import CreateInvoice from '../pages/Invoices/CreateInvoice';
import ProductFormModal from '../components/products/ProductFormModal';
import { getInvoices } from '../services/storage';
import { renderWithProviders, seedStorage, userEvent } from './testUtils';

describe('CreateInvoice and ProductFormModal numeric input UX', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('initializes Price, Tax, and Discount as empty without a stuck 0, strips leading zeros on typing, and allows clearing', async () => {
    seedStorage({ customers: [{ id: 'C-1', name: 'Acme Builders' }], invoices: [], products: [] });
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/invoices/new" element={<CreateInvoice customers={[{ id: 'C-1', name: 'Acme Builders' }]} />} />
      </Routes>,
      { route: '/invoices/new' }
    );

    const qtyInput = screen.getByLabelText('Quantity');
    const priceInput = screen.getByLabelText('Price');
    const taxInput = screen.getByLabelText('Tax (%)');
    const discountInput = screen.getByLabelText('Discount (₹)');

    expect(qtyInput).toHaveValue(1);
    expect(priceInput.value).toBe('');
    expect(taxInput.value).toBe('');
    expect(discountInput.value).toBe('');

    // Typing "052" does not leave a leading 0
    await user.type(priceInput, '052');
    expect(priceInput.value).toBe('52');

    await user.type(taxInput, '018');
    expect(taxInput.value).toBe('18');

    await user.type(discountInput, '052');
    expect(discountInput.value).toBe('52');

    // Decimals like 0.5 remain valid
    fireEvent.change(discountInput, { target: { value: '0.5' } });
    expect(discountInput.value).toBe('0.5');

    // Backspacing all digits leaves empty string rather than snapping back to 0
    await user.type(priceInput, '{Backspace}{Backspace}');
    expect(priceInput.value).toBe('');

    await user.type(qtyInput, '{Backspace}');
    expect(qtyInput.value).toBe('');

    await user.type(taxInput, '{Backspace}{Backspace}');
    expect(taxInput.value).toBe('');

    // Adding another row also starts with empty Price
    await user.click(screen.getByRole('button', { name: '+ Add Item' }));
    const priceInputs = screen.getAllByLabelText('Price');
    expect(priceInputs).toHaveLength(2);
    expect(priceInputs[1].value).toBe('');
  });

  test('coerces blank Tax/Discount to 0 and saves clean numbers in invoice payload', async () => {
    seedStorage({ customers: [{ id: 'C-1', name: 'Acme Builders' }], invoices: [], products: [] });
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/invoices/new" element={<CreateInvoice customers={[{ id: 'C-1', name: 'Acme Builders' }]} />} />
        <Route path="/invoices" element={<div>Invoices List</div>} />
      </Routes>,
      { route: '/invoices/new' }
    );

    await user.type(screen.getByPlaceholderText('Enter or select customer'), 'Acme Builders');
    const dueDateInput = document.querySelectorAll('input[type="date"]')[1];
    fireEvent.change(dueDateInput, { target: { value: '2026-12-31' } });

    await user.type(screen.getByPlaceholderText('Item Description'), 'Steel Rods');

    const qtyInput = screen.getByLabelText('Quantity');
    await user.clear(qtyInput);
    await user.type(qtyInput, '02');
    expect(qtyInput.value).toBe('2');

    const priceInput = screen.getByLabelText('Price');
    await user.type(priceInput, '052');
    expect(priceInput.value).toBe('52');

    // Leave Tax and Discount empty
    expect(screen.getByLabelText('Tax (%)').value).toBe('');
    expect(screen.getByLabelText('Discount (₹)').value).toBe('');

    await user.click(screen.getByRole('button', { name: 'Save Invoice' }));

    expect(screen.getByText('Invoices List')).toBeInTheDocument();
    const saved = getInvoices();
    expect(saved).toHaveLength(1);
    expect(saved[0].items[0].quantity).toBe(2);
    expect(saved[0].items[0].price).toBe(52);
    expect(saved[0].subtotal).toBe(104);
    expect(saved[0].tax).toBe(0);
    expect(saved[0].discount).toBe(0);
    expect(saved[0].total).toBe(104);
  });

  test('ProductFormModal strips leading zeros when editing zero-valued price or stock and allows clearing', async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();

    renderWithProviders(
      <ProductFormModal
        isOpen
        onClose={jest.fn()}
        onSave={onSave}
        editingItem={{
          id: 'PROD-001',
          name: 'Sand',
          sku: 'PROD-001',
          type: 'Product',
          price: 0,
          gst: 18,
          stock: 0,
        }}
        existingProducts={[]}
      />
    );

    const priceInput = screen.getByLabelText(/Selling Price/i);
    const stockInput = screen.getByLabelText(/Available Stock/i);

    fireEvent.change(priceInput, { target: { value: '052' } });
    expect(priceInput.value).toBe('52');

    fireEvent.change(stockInput, { target: { value: '075' } });
    expect(stockInput.value).toBe('75');

    await user.clear(priceInput);
    expect(priceInput.value).toBe('');
  });
});
