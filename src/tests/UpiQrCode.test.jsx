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

