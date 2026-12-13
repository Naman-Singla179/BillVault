import { useState } from 'react';
import { screen, waitFor, act, cleanup } from '@testing-library/react';
import PaymentForm from '../components/payment/PaymentForm';
import { renderWithProviders, seedStorage, userEvent } from './testUtils';
import { KEYS, STORAGE_EVENT } from '../services/storage';

const CUSTOMER = {
  id: 'C-1',
  name: 'Acme Builders',
  email: 'billing@acme.example',
  phone: '9876543210',
};

const INVOICE_UNPAID = {
  id: 'INV-0001',
  customerId: 'C-1',
  total: 1500,
  dueDate: '2026-12-31',
  status: 'PENDING',
};

const INVOICE_SECOND = {
  id: 'INV-0002',
  customerId: 'C-1',
  total: 750,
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
  // First combobox is Invoice, second is Payment Method
  return screen.getAllByRole('combobox')[0];
}

function getAmountInput() {
  return screen.getByPlaceholderText('Enter amount');
}

describe('PaymentForm prefill behaviour', () => {
  test('an unpaid invoice prefills the invoice and its full amount', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID],
      payments: [],
    });

    renderWithProviders(<PaymentForm />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0001', amount: 1500 },
      },
    });

    await flushMicrotasks();

    expect(getInvoiceSelect()).toHaveValue('INV-0001');
    expect(getAmountInput()).toHaveValue(1500);
    expect(screen.queryByText("That invoice couldn't be found.")).toBeNull();
  });

  test('a partially paid invoice prefills the remaining amount, not the total', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID],
      payments: [
        {
          id: 'PAY-1',
          invoiceId: 'INV-0001',
          amount: 1000,
          method: 'Cash',
          date: '2026-11-01',
        },
      ],
    });

    renderWithProviders(<PaymentForm />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0001', amount: 1500 },
      },
    });

    await flushMicrotasks();

    expect(getInvoiceSelect()).toHaveValue('INV-0001');
    // 1500 total - 1000 paid = 500 remaining
    expect(getAmountInput()).toHaveValue(500);
  });

  test('invoice exists only in storage at first render and reaches context a moment later: prefill appears with no missing toast', async () => {
    // AppProvider mounts with only INV-0001 initially.
    localStorage.setItem(KEYS.customers, JSON.stringify([CUSTOMER]));
    localStorage.setItem(KEYS.invoices, JSON.stringify([INVOICE_UNPAID]));
    localStorage.setItem(KEYS.payments, JSON.stringify([]));

    function DelayedMountHarness() {
      const [showForm, setShowForm] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setShowForm(true)}>
            Mount Form
          </button>
          {showForm && <PaymentForm />}
        </div>
      );
    }

    const user = userEvent.setup();
    renderWithProviders(<DelayedMountHarness />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0002', amount: 750 },
      },
    });

    // Write INV-0002 directly to storage without firing STORAGE_EVENT yet,
    // simulating an async event that hasn't updated AppContext on first render.
    localStorage.setItem(
      KEYS.invoices,
      JSON.stringify([INVOICE_UNPAID, INVOICE_SECOND])
    );

    await user.click(screen.getByRole('button', { name: 'Mount Form' }));

    // First render: AppContext does not have INV-0002 yet, but storage DOES.
    // Form must NOT flash "That invoice couldn't be found."
    expect(getInvoiceSelect()).toHaveValue('');
    expect(screen.queryByText("That invoice couldn't be found.")).toBeNull();

    // Now the async STORAGE_EVENT delivers INV-0002 into AppContext.
    act(() => {
      window.dispatchEvent(
        new CustomEvent(STORAGE_EVENT, { detail: { key: KEYS.invoices } })
      );
    });

    await waitFor(() => {
      expect(getInvoiceSelect()).toHaveValue('INV-0002');
      expect(getAmountInput()).toHaveValue(750);
    });
    expect(screen.queryByText("That invoice couldn't be found.")).toBeNull();
  });

  test('an unknown invoice id shows exactly one toast and leaves the form empty', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID],
      payments: [],
    });

    const { rerender } = renderWithProviders(<PaymentForm />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-9999', amount: 400 },
      },
    });

    await flushMicrotasks();

    // Trigger an unrelated re-render to ensure the toast stays at count 1
    rerender(<PaymentForm />);

    const toasts = await screen.findAllByText("That invoice couldn't be found.");
    expect(toasts).toHaveLength(1);
    expect(getInvoiceSelect()).toHaveValue('');
    expect(getAmountInput()).toHaveValue(null);
  });

  test('after recording a payment the form resets and the prefill does not come back', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID, INVOICE_SECOND],
      payments: [],
    });

    const user = userEvent.setup();
    const { container } = renderWithProviders(<PaymentForm />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0001', amount: 1500 },
      },
    });

    await flushMicrotasks();

    expect(getInvoiceSelect()).toHaveValue('INV-0001');
    expect(getAmountInput()).toHaveValue(1500);

    // Edit amount to record a partial payment so INV-0001 remains open
    // and the form remains visible after AppContext updates.
    const amountInput = getAmountInput();
    await user.clear(amountInput);
    await user.type(amountInput, '600');

    const dateInput = container.querySelector('input[type="date"]');
    await user.type(dateInput, '2026-12-06');

    await user.click(screen.getByRole('button', { name: 'Record Payment' }));

    await flushMicrotasks();

    expect(await screen.findByText('Payment recorded')).toBeInTheDocument();
    expect(getInvoiceSelect()).toHaveValue('');
    expect(getAmountInput()).toHaveValue(null);
    expect(dateInput).toHaveValue('');
  });

  test('opening /payments with no state gives an empty form', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID],
      payments: [],
    });

    renderWithProviders(<PaymentForm />, { route: '/payments' });

    await flushMicrotasks();

    expect(getInvoiceSelect()).toHaveValue('');
    expect(getAmountInput()).toHaveValue(null);
    expect(screen.queryByText("That invoice couldn't be found.")).toBeNull();
  });

  test('passes smaller amount than remaining: prefills the smaller passed amount', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID],
      payments: [],
    });

    renderWithProviders(<PaymentForm />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0001', amount: 400 },
      },
    });

    await flushMicrotasks();

    expect(getInvoiceSelect()).toHaveValue('INV-0001');
    expect(getAmountInput()).toHaveValue(400);
  });

  test('no valid amount passed in route state: prefills the remaining balance', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID],
      payments: [
        {
          id: 'PAY-1',
          invoiceId: 'INV-0001',
          amount: 500,
          method: 'Cash',
          date: '2026-11-01',
        },
      ],
    });

    renderWithProviders(<PaymentForm />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0001', amount: -25 },
      },
    });

    await flushMicrotasks();

    expect(getInvoiceSelect()).toHaveValue('INV-0001');
    expect(getAmountInput()).toHaveValue(1000);
  });

  test('fully paid invoice in route state alongside another unpaid invoice prefills no amount and shows no missing toast', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID, INVOICE_SECOND],
      payments: [
        {
          id: 'PAY-FULL',
          invoiceId: 'INV-0001',
          amount: 1500,
          method: 'Cash',
          date: '2026-11-01',
        },
      ],
    });

    renderWithProviders(<PaymentForm />, {
      route: {
        pathname: '/payments',
        state: { invoiceId: 'INV-0001', amount: 1500 },
      },
    });

    await flushMicrotasks();

    expect(getInvoiceSelect()).toHaveValue('');
    expect(getAmountInput()).toHaveValue(null);
    expect(screen.queryByText("That invoice couldn't be found.")).toBeNull();
  });

  test('selects the clicked invoice from ?invoiceId= query param (not the first invoice) and autofills remaining balance', async () => {
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID, INVOICE_SECOND],
      payments: [
        {
          id: 'PAY-2',
          invoiceId: 'INV-0002',
          amount: 100,
          method: 'Cash',
          date: '2026-11-01',
        },
      ],
    });

    renderWithProviders(<PaymentForm />, {
      route: '/payments?invoiceId=INV-0002',
    });

    await flushMicrotasks();

    expect(getInvoiceSelect()).toHaveValue('INV-0002');
    expect(getAmountInput()).toHaveValue(650);
    expect(screen.queryByText("That invoice couldn't be found.")).toBeNull();
  });

  test('supports ?id=, ?invoice= matching invoiceNumber, and updating initialInvoiceId prop', async () => {
    const numberedInvoice = {
      id: 'uuid-99',
      invoiceNumber: 'BV-2026-99',
      customerId: 'C-1',
      total: 900,
      dueDate: '2026-12-31',
      status: 'PENDING',
    };
    seedStorage({
      customers: [CUSTOMER],
      invoices: [INVOICE_UNPAID, INVOICE_SECOND, numberedInvoice],
      payments: [],
    });

    renderWithProviders(<PaymentForm />, {
      route: '/payments?id=INV-0002',
    });
    await flushMicrotasks();
    expect(getInvoiceSelect()).toHaveValue('INV-0002');
    expect(getAmountInput()).toHaveValue(750);

    cleanup();
    renderWithProviders(<PaymentForm />, {
      route: '/payments?invoice=BV-2026-99',
    });
    await flushMicrotasks();
    expect(getInvoiceSelect()).toHaveValue('uuid-99');
    expect(getAmountInput()).toHaveValue(900);

    cleanup();
    const { rerender } = renderWithProviders(
      <PaymentForm initialInvoiceId="INV-0002" />,
      { route: '/payments' }
    );
    await flushMicrotasks();
    expect(getInvoiceSelect()).toHaveValue('INV-0002');
    expect(getAmountInput()).toHaveValue(750);

    rerender(<PaymentForm initialInvoiceId="INV-0001" />);
    await flushMicrotasks();
    expect(getInvoiceSelect()).toHaveValue('INV-0001');
    expect(getAmountInput()).toHaveValue(1500);
  });
});
