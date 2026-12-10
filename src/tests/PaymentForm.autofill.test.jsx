import { screen, act } from '@testing-library/react';
import PaymentForm from '../components/payment/PaymentForm';
import { renderWithProviders, seedStorage, userEvent } from './testUtils';

const CUSTOMER = {
  id: 'C-1',
  name: 'Acme Builders',
  email: 'billing@acme.example',
  phone: '9876543210',
};

const INVOICE_ONE = {
  id: 'INV-0001',
  customerId: 'C-1',
  total: 2360.5,
  dueDate: '2026-12-31',
  status: 'PENDING',
};

const INVOICE_TWO = {
  id: 'INV-0002',
  customerId: 'C-1',
  total: 1500,
  dueDate: '2026-12-31',
  status: 'PENDING',
};

const INVOICE_TYPED_CUSTOMER = {
  id: 'INV-0003',
  customerId: 'Surya Traders',
  customerPhone: '9876501234',
  customerEmail: 'accounts@surya.example',
  customerAddress: 'Plot 14, Industrial Area',
  total: 800,
  dueDate: '2026-12-31',
  status: 'PENDING',
};

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function getInvoiceSelect() {
  return screen.getAllByRole('combobox')[0];
}

function getAmountInput() {
  return screen.getByPlaceholderText('Enter amount');
}

describe('PaymentForm autofill, helper line, and Share customer resolution', () => {
  test('picking an invoice by hand autofills its remaining balance and shows the helper line', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_ONE, INVOICE_TWO],
      payments: [
        {
          id: 'PAY-1',
          invoiceId: 'INV-0002',
          amount: 500,
          method: 'Cash',
          date: '2026-11-01',
        },
      ],
    });
    await flushMicrotasks();

    const user = userEvent.setup();
    renderWithProviders(<PaymentForm />, { route: '/payments' });

    expect(getInvoiceSelect()).toHaveValue('');
    expect(getAmountInput()).toHaveValue(null);
    expect(screen.queryByText(/Remaining balance:/)).toBeNull();

    // Pick INV-0001 (decimal total 2360.50 -> formatted without trailing zeros as "2360.5")
    await user.selectOptions(getInvoiceSelect(), 'INV-0001');

    expect(getAmountInput().value).toBe('2360.5');
    expect(screen.getByText('Remaining balance: ₹2360.50')).toBeInTheDocument();

    // Switch to INV-0002 (1500 - 500 paid = 1000 remaining)
    await user.selectOptions(getInvoiceSelect(), 'INV-0002');

    expect(getAmountInput().value).toBe('1000');
    expect(screen.getByText('Remaining balance: ₹1000.00')).toBeInTheDocument();
  });

  test('typing an amount keeps it across unrelated changes; switching invoice resets to new remaining balance; blank option clears it', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_ONE, INVOICE_TWO],
      payments: [],
    });
    await flushMicrotasks();

    const user = userEvent.setup();
    renderWithProviders(<PaymentForm />, { route: '/payments' });

    await user.selectOptions(getInvoiceSelect(), 'INV-0001');
    expect(getAmountInput().value).toBe('2360.5');

    // Type a custom amount and verify changing payment method keeps the typed value
    await user.clear(getAmountInput());
    await user.type(getAmountInput(), '450');
    expect(getAmountInput().value).toBe('450');

    const methodSelect = screen.getAllByRole('combobox')[1];
    await user.selectOptions(methodSelect, 'UPI');
    expect(getAmountInput().value).toBe('450');

    // Switching to another invoice resets amountTouched and autofills the new balance
    await user.selectOptions(getInvoiceSelect(), 'INV-0002');
    expect(getAmountInput().value).toBe('1500');
    expect(screen.getByText('Remaining balance: ₹1500.00')).toBeInTheDocument();

    // Type again, then select blank option -> amount and helper line clear
    await user.clear(getAmountInput());
    await user.type(getAmountInput(), '300');
    expect(getAmountInput().value).toBe('300');

    await user.selectOptions(getInvoiceSelect(), '');
    expect(getAmountInput()).toHaveValue(null);
    expect(getAmountInput().value).toBe('');
    expect(screen.queryByText(/Remaining balance:/)).toBeNull();
  });

  test('validation still checks remaining balance when submitting an edited amount', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_TWO],
      payments: [
        {
          id: 'PAY-1',
          invoiceId: 'INV-0002',
          amount: 500,
          method: 'Cash',
          date: '2026-11-01',
        },
      ],
    });
    await flushMicrotasks();

    const user = userEvent.setup();
    const { container } = renderWithProviders(<PaymentForm />, { route: '/payments' });

    await user.selectOptions(getInvoiceSelect(), 'INV-0002');
    expect(getAmountInput().value).toBe('1000');

    await user.clear(getAmountInput());
    await user.type(getAmountInput(), '1200');

    const dateInput = container.querySelector('input[type="date"]');
    await user.type(dateInput, '2026-12-08');
    await user.click(screen.getByRole('button', { name: 'Record Payment' }));

    expect(
      screen.getByText('Amount exceeds remaining balance of ₹1000.')
    ).toBeInTheDocument();
  });

  test('invoice for a typed customer with phone and email on the invoice populates dropdown label and Share card without hints', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_TYPED_CUSTOMER],
      payments: [],
      business: { name: 'Demo Biz', upiId: 'demo@upi' },
    });
    await flushMicrotasks();

    const user = userEvent.setup();
    renderWithProviders(<PaymentForm />, { route: '/payments' });

    // Dropdown label agrees with resolved customer name
    const option = screen.getByRole('option', {
      name: /INV-0003 - Surya Traders - ₹800\.00 remaining/,
    });
    expect(option).toBeInTheDocument();

    await user.selectOptions(getInvoiceSelect(), 'INV-0003');

    // Share card greets typed customer name and uses phone/email from the invoice
    expect(screen.getByText('Dear Surya Traders,')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /whatsapp/i }).href).toMatch(
      /wa\.me\/919876501234/
    );
    expect(screen.getByRole('link', { name: /^gmail$/i }).href).toMatch(
      /mail\.google\.com\/mail\/.*to=accounts%40surya\.example/
    );
    expect(screen.queryByText(/No valid phone/i)).toBeNull();
    expect(screen.queryByText(/No valid email/i)).toBeNull();
  });

  test('route prefill rule is preserved alongside manual switching between invoices', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_ONE, INVOICE_TWO],
      payments: [],
    });
    await flushMicrotasks();

    const user = userEvent.setup();
    renderWithProviders(<PaymentForm />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0001', amount: 400 },
      },
    });

    // Starts with smaller route-prefill amount (400 < 2360.5)
    expect(getInvoiceSelect()).toHaveValue('INV-0001');
    expect(getAmountInput().value).toBe('400');

    // Switch to INV-0002 -> uses INV-0002 remaining balance
    await user.selectOptions(getInvoiceSelect(), 'INV-0002');
    expect(getAmountInput().value).toBe('1500');

    // Switch back to INV-0001 -> retains route-prefill rule while unconsumed
    await user.selectOptions(getInvoiceSelect(), 'INV-0001');
    expect(getAmountInput().value).toBe('400');
  });
});
