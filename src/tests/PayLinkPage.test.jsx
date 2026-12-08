import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import App from '../App';
import PayLinkPage from '../pages/PayLinkPage';
import { ToastProvider } from '../context/ToastContext';
import { AppProvider } from '../context/AppContext';
import { store } from '../store';
import { renderWithProviders, userEvent } from './testUtils';

describe('PayLinkPage', () => {
  test('renders payee, amount, upi:// pay button, copy control, and QR section with EMPTY localStorage', async () => {
    expect(localStorage.length).toBe(0);

    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { container } = renderWithProviders(<PayLinkPage />, {
      route: '/pay?pa=test%40okicici&pn=Test&am=295&tn=Invoice%20X',
    });

    expect(screen.getByRole('heading', { name: 'Test' })).toBeInTheDocument();
    expect(screen.getByText('Invoice X')).toBeInTheDocument();
    expect(screen.getByText('₹295.00')).toBeInTheDocument();

    const payButton = screen.getByRole('link', { name: /Pay ₹295\.00 with UPI app/i });
    expect(payButton).toHaveAttribute(
      'href',
      'upi://pay?pa=test%40okicici&pn=Test&am=295.00&cu=INR&tn=Invoice%20X'
    );

    expect(
      screen.getByText('If nothing opens, copy the UPI ID and pay from your UPI app.')
    ).toBeInTheDocument();

    expect(screen.getByText('test@okicici')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /copy upi id/i }));
    expect(writeText).toHaveBeenCalledWith('test@okicici');
    await waitFor(() => {
      expect(screen.getByText(/upi id copied to clipboard/i)).toBeInTheDocument();
    });

    expect(
      screen.getByText('On a computer? Scan this with any UPI app on your phone.')
    ).toBeInTheDocument();
    expect(
      container.querySelector('.upi-qr-container, .upi-qr-error')
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /business profile/i })).toBeNull();
  });

  test('shows manual copy fallback when clipboard copy fails', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: jest.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });

    renderWithProviders(<PayLinkPage />, {
      route: '/pay?pa=test%40okicici&pn=Test&am=295&tn=Invoice%20X',
    });

    await user.click(screen.getByRole('button', { name: /copy upi id/i }));

    expect(
      screen.getByText(/couldn't copy automatically — copy it manually:/i)
    ).toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: /upi id/i });
    expect(input).toHaveValue('test@okicici');
  });

  test('does not read stored businessProfile even when localStorage has business data', () => {
    localStorage.setItem(
      'billvault_business',
      JSON.stringify({ name: 'Stored Biz', upiId: 'stored@upi' })
    );

    renderWithProviders(<PayLinkPage />, {
      route: '/pay?pa=link%40okaxis&am=150',
    });

    expect(screen.getByRole('heading', { name: 'Business' })).toBeInTheDocument();
    expect(screen.queryByText('Stored Biz')).toBeNull();
    expect(screen.queryByText('stored@upi')).toBeNull();
    expect(screen.getByText('link@okaxis')).toBeInTheDocument();
  });

  test.each([
    '/pay',
    '/pay?am=295',
    '/pay?pa=invalid-upi&am=295',
    '/pay?pa=test%40okicici',
    '/pay?pa=test%40okicici&am=0',
    '/pay?pa=test%40okicici&am=-10',
    '/pay?pa=test%40okicici&am=10.123',
    '/pay?pa=test%40okicici&am=abc',
  ])('invalid or missing params (%s) show ErrorState and no pay button', (route) => {
    renderWithProviders(<PayLinkPage />, { route });

    expect(screen.getByText("This payment link isn't valid")).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /with upi app/i })).toBeNull();
  });

  test('renders /pay as a standalone public route without app navbar', () => {
    window.history.pushState(
      {},
      '',
      '/pay?pa=test%40okicici&pn=Test&am=295&tn=Invoice%20X'
    );
    render(
      <Provider store={store}>
        <ToastProvider>
          <AppProvider>
            <App />
          </AppProvider>
        </ToastProvider>
      </Provider>
    );

    expect(screen.getByRole('heading', { name: 'Test' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Payments' })).toBeNull();
    window.history.pushState({}, '', '/');
  });
});
