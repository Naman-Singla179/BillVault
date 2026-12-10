import { screen } from '@testing-library/react';
import { renderWithProviders, seedStorage } from './testUtils';
import UpiQrCode from '../components/payment/UpiQrCode';

describe('UpiQrCode — invalid UPI ID', () => {
  test('shows "doesn\'t look valid" message when UPI ID is malformed', () => {
    seedStorage({
      business: { name: 'TestCo', upiId: 'not-a-valid-id' }, // no @ → invalid
      invoices: [],
      customers: [],
      payments: [],
    });

    renderWithProviders(<UpiQrCode amount={500} invoiceId="INV-0001" />);

    expect(
      screen.getByText(/that upi id doesn't look valid/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /business profile/i })).toBeInTheDocument();
  });
});

describe('UpiQrCode — offline state', () => {
  let onlineGetter;

  beforeEach(() => {
    onlineGetter = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  });

  afterEach(() => {
    onlineGetter.mockRestore();
  });

  test('shows offline message immediately without waiting 10 s', () => {
    seedStorage({
      business: { name: 'TestCo', upiId: 'testco@upi' },
      invoices: [],
      customers: [],
      payments: [],
    });

    renderWithProviders(<UpiQrCode amount={500} invoiceId="INV-0001" />);

    // The offline message must already be in the DOM — no fake timers needed
    expect(
      screen.getByText(/you're offline/i)
    ).toBeInTheDocument();
  });

  test('does not show the Retry button when offline', () => {
    seedStorage({
      business: { name: 'TestCo', upiId: 'testco@upi' },
      invoices: [],
      customers: [],
      payments: [],
    });

    renderWithProviders(<UpiQrCode amount={500} invoiceId="INV-0001" />);

    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });
});

describe('UpiQrCode — explicit upiId and payeeName props', () => {
  test('uses passed upiId and payeeName props even when business profile in storage is empty', () => {
    const { container } = renderWithProviders(
      <UpiQrCode amount={295} upiId="custom@okicici" payeeName="Custom Payee" note="Order 9" />
    );

    expect(screen.queryByRole('link', { name: /business profile/i })).toBeNull();
    expect(container.querySelector('.upi-qr-container')).toBeInTheDocument();
  });
});

