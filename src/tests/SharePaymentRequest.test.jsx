import { screen, waitFor } from '@testing-library/react';
import { renderWithProviders, seedStorage, userEvent } from './testUtils';
import SharePaymentRequest from '../components/payment/SharePaymentRequest';

const INVOICE = {
  id: 'INV-1001',
  customerId: 'C1',
  total: 1500,
  dueDate: '2026-12-31',
  status: 'PENDING',
};

const CUSTOMER_FULL = {
  id: 'C1',
  name: 'Riya Sharma',
  email: 'riya@example.com',
  phone: '9876543210',
};

const CUSTOMER_MISSING = {
  id: 'C1',
  name: 'Ghost User',
  email: 'not-an-email',
  phone: '123',
};

function setup({ customer = CUSTOMER_FULL, amountDue = 1500 } = {}) {
  seedStorage({
    invoices: [INVOICE],
    customers: [customer],
    payments: [],
    business: { name: 'TestCo', upiId: 'testco@upi' },
  });

  return renderWithProviders(
    <SharePaymentRequest
      invoiceId="INV-1001"
      amountDue={amountDue}
      customer={customer}
      dueDate="2026-12-31"
    />
  );
}

describe('SharePaymentRequest', () => {
  test('renders WhatsApp link, Gmail link, and Copy button without a mailto Email link', () => {
    const { container } = setup();
    expect(screen.getByRole('link', { name: /whatsapp/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^gmail$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy message/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^email$/i })).toBeNull();
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  test('WhatsApp link has correct href with phone number', () => {
    setup();
    const link = screen.getByRole('link', { name: /whatsapp/i });
    expect(link.href).toMatch(/wa\.me\/919876543210/);
  });

  test('Gmail link has correct mail.google.com compose href with recipient', () => {
    setup();
    const link = screen.getByRole('link', { name: /^gmail$/i });
    const gmailUrl = new URL(link.href);
    expect(gmailUrl.host).toBe('mail.google.com');
    expect(gmailUrl.searchParams.get('to')).toBe('riya@example.com');
  });

  test('phone hint appears when customer has no valid phone', () => {
    setup({ customer: CUSTOMER_MISSING });
    expect(screen.getByText(/no valid phone/i)).toBeInTheDocument();
  });

  test('email hint appears when customer has no valid email', () => {
    setup({ customer: CUSTOMER_MISSING });
    expect(screen.getByText(/no valid email/i)).toBeInTheDocument();
  });

  test('no hints when customer has valid phone and email', () => {
    setup();
    expect(screen.queryByText(/no valid phone/i)).toBeNull();
    expect(screen.queryByText(/no valid email/i)).toBeNull();
  });

  test('copy success: shows success toast', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: jest.fn().mockResolvedValue(undefined) },
      configurable: true,
    });

    setup();
    await user.click(screen.getByRole('button', { name: /copy message/i }));

    await waitFor(() => {
      expect(screen.getByText(/copied to clipboard/i)).toBeInTheDocument();
    });
    // No fallback textarea
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  test('copy failure: shows error toast and fallback textarea', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: jest.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });

    setup();
    await user.click(screen.getByRole('button', { name: /copy message/i }));

    await waitFor(() => {
      expect(screen.getByText(/could not copy/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('textbox', { name: /payment request message/i })).toBeInTheDocument();
  });

  test('renders nothing when amountDue is 0', () => {
    setup({ amountDue: 0 });
    // The share card title must not appear
    expect(screen.queryByText(/share payment request/i)).toBeNull();
  });

  test('renders nothing when amountDue is negative', () => {
    setup({ amountDue: -100 });
    expect(screen.queryByText(/share payment request/i)).toBeNull();
  });

  test('does not render mailto Email link or obsolete hint, Gmail link works, and preview renders clickable Pay link', async () => {
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { container } = setup();

    expect(screen.queryByRole('link', { name: /^email$/i })).toBeNull();
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(
      screen.queryByText(/nothing opened\? use gmail or copy message\./i)
    ).toBeNull();

    const gmailLink = screen.getByRole('link', { name: /^gmail$/i });
    expect(gmailLink).toHaveAttribute('target', '_blank');
    expect(gmailLink).toHaveAttribute('rel', expect.stringContaining('noopener'));
    const gmailUrl = new URL(gmailLink.href);
    expect(gmailUrl.host).toBe('mail.google.com');
    expect(gmailUrl.searchParams.get('to')).toBe('riya@example.com');
    expect(gmailUrl.searchParams.get('body')).toContain('/pay?pa=testco%40upi');
    expect(gmailUrl.searchParams.get('body')).not.toContain('upi://');

    const previewBox = container.querySelector('.share-request__preview');
    expect(previewBox).toBeInTheDocument();
    expect(previewBox).toHaveTextContent(/Pay here: https?:\/\/.+\/pay\?pa=testco%40upi/);

    const clickablePayLink = previewBox.querySelector('a.share-request__pay-link');
    expect(clickablePayLink).toBeInTheDocument();
    expect(clickablePayLink).toHaveAttribute('target', '_blank');
    expect(clickablePayLink).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(clickablePayLink.getAttribute('href')).toMatch(
      /^https?:\/\/.+\/pay\?pa=testco%40upi/
    );
    expect(clickablePayLink.textContent).toBe(clickablePayLink.getAttribute('href'));

    await user.click(screen.getByRole('button', { name: /copy message/i }));
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0][0];
    expect(copiedText).toMatch(/Pay here: https?:\/\/.+\/pay\?pa=testco%40upi/);
    expect(copiedText).not.toContain('upi://');
  });

  test('Gmail link omits "to" parameter when customer email is invalid', () => {
    setup({ customer: CUSTOMER_MISSING });

    const gmailLink = screen.getByRole('link', { name: /^gmail$/i });
    const gmailUrl = new URL(gmailLink.href);
    expect(gmailUrl.host).toBe('mail.google.com');
    expect(gmailUrl.searchParams.has('to')).toBe(false);
  });

  test('renders Preview Invoice PDF and Download / Print Invoice PDF links for active invoice', () => {
    setup();

    const previewLink = screen.getByRole('link', { name: /preview invoice pdf/i });
    expect(previewLink).toHaveAttribute(
      'href',
      '/invoice-preview?invoiceId=INV-1001'
    );

    const printLink = screen.getByRole('link', {
      name: /download \/ print invoice pdf/i,
    });
    expect(printLink).toHaveAttribute(
      'href',
      '/invoice-preview?invoiceId=INV-1001&print=1'
    );

    expect(
      screen.getByText(/save the invoice pdf \(with the upi qr code inside\) to attach and send on whatsapp or gmail\./i)
    ).toBeInTheDocument();
  });

  test('uses invoice.id when passed as an invoice object prop for PDF action links', () => {
    seedStorage({
      invoices: [INVOICE],
      customers: [CUSTOMER_FULL],
      payments: [],
      business: { name: 'TestCo', upiId: 'testco@upi' },
    });

    renderWithProviders(
      <SharePaymentRequest
        invoice={{ id: 'INV-2026' }}
        amountDue={1500}
        customer={CUSTOMER_FULL}
        dueDate="2026-12-31"
      />
    );

    expect(
      screen.getByRole('link', { name: /preview invoice pdf/i })
    ).toHaveAttribute('href', '/invoice-preview?invoiceId=INV-2026');
    expect(
      screen.getByRole('link', { name: /download \/ print invoice pdf/i })
    ).toHaveAttribute('href', '/invoice-preview?invoiceId=INV-2026&print=1');
  });
});
