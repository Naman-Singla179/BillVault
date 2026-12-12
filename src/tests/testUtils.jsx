/* eslint-disable react-refresh/only-export-components */
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { AppProvider } from '../context/AppContext';
import { store } from '../store';
import {
  saveCustomers,
  saveInvoices,
  savePayments,
  saveProducts,
  saveBusiness,
  saveSettings,
} from '../services/storage';

export function renderWithProviders(ui, { route = '/', ...renderOptions } = {}) {
  function Wrapper({ children }) {
    return (
      <Provider store={store}>
        <MemoryRouter initialEntries={[route]}>
          <ToastProvider>
            <AuthProvider>
              <AppProvider>
                {children}
              </AppProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      </Provider>
    );
  }

  return render(ui, { wrapper: Wrapper, ...renderOptions });
}

export function seedStorage({ customers, invoices, payments, products, business, settings } = {}) {
  if (customers !== undefined) {
    saveCustomers(customers);
  }
  if (invoices !== undefined) {
    saveInvoices(invoices);
  }
  if (payments !== undefined) {
    savePayments(payments);
  }
  if (products !== undefined) {
    saveProducts(products);
  }
  if (business !== undefined) {
    saveBusiness(business);
  }
  if (settings !== undefined) {
    saveSettings(settings);
  }
}

export * from '@testing-library/react';
export { userEvent };
