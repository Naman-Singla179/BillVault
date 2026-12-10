/**
 * customerSync.test.js
 *
 * Tests single-writer customer synchronization:
 * - Redux customerSlice is the sole writer (addCustomer, updateCustomer, deleteCustomer)
 * - localStorage['billvault_customers'] and getCustomers() stay in sync
 * - AppContext.customers acts as a read-only mirror updated via queueMicrotask STORAGE_EVENT
 * - Cross-tab native "storage" events sync both Redux store and AppContext
 * - App.jsx routes customer callbacks through Redux dispatch while preserving numeric IDs
 */

import { act, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import App from '../App';
import { store } from '../store/index';
import {
  addCustomer,
  updateCustomer,
  deleteCustomer,
  setCustomers,
} from '../store/slices/customerSlice';
import {
  getCustomers,
  saveCustomers,
  KEYS,
} from '../services/storage';
import { AppProvider, useApp } from '../context/AppContext';
import { ToastProvider } from '../context/ToastContext';
import { renderWithProviders, userEvent } from './testUtils';

function resetStore() {
  store.dispatch(setCustomers([]));
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const SAMPLE_CUSTOMER = {
  id: 101,
  name: 'Acme Constructions',
  email: 'billing@acme.in',
  phone: '9876543210',
  gstin: '',
  address: 'Plot 12, Industrial Area',
};

describe('customerSync – no reducer-reentry errors', () => {
  let errorMessages;
  let consoleErrorSpy;
  let onWindowError;

  beforeEach(() => {
    localStorage.clear();
    resetStore();
    errorMessages = [];
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation((...args) => {
      errorMessages.push(args.map(String).join(' '));
    });
    onWindowError = (event) => {
      errorMessages.push(String(event?.message || event?.error || event));
    };
    window.addEventListener('error', onWindowError);
  });

  afterEach(() => {
    window.removeEventListener('error', onWindowError);
    consoleErrorSpy.mockRestore();
  });

  test('dispatching addCustomer, updateCustomer, deleteCustomer produces zero getState-in-reducer errors', async () => {
    expect(() => {
      store.dispatch(addCustomer(SAMPLE_CUSTOMER));
      store.dispatch(
        updateCustomer({
          id: SAMPLE_CUSTOMER.id,
          data: { ...SAMPLE_CUSTOMER, name: 'Acme Updated' },
        })
      );
      store.dispatch(deleteCustomer(SAMPLE_CUSTOMER.id));
    }).not.toThrow();

    await flush();

    const hasIllegalDispatch = errorMessages.some(
      (msg) =>
        msg.toLowerCase().includes('reducer') ||
        msg.toLowerCase().includes('dispatching') ||
        msg.toLowerCase().includes('getstate')
    );
    expect(hasIllegalDispatch).toBe(false);
  });
});

describe('customerSync – Redux single writer and AppContext read-only mirror', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  test('useApp() exposes read-only customers mirror without write helpers', () => {
    let contextValue;
    function ContextInspector() {
      contextValue = useApp();
      return <div data-testid="len">{contextValue.customers.length}</div>;
    }

    renderWithProviders(<ContextInspector />);

    expect(Array.isArray(contextValue.customers)).toBe(true);
    expect(typeof contextValue.getCustomerById).toBe('function');
    expect(contextValue.addCustomer).toBeUndefined();
    expect(contextValue.updateCustomer).toBeUndefined();
    expect(contextValue.deleteCustomer).toBeUndefined();
  });

  test('addCustomer, updateCustomer, deleteCustomer persist to localStorage and update AppContext via microtask', async () => {
    function CustomerConsumer() {
      const { customers } = useApp();
      return (
        <div>
          <span data-testid="count">{customers.length}</span>
          <span data-testid="names">{customers.map((c) => c.name).join('|')}</span>
        </div>
      );
    }

    renderWithProviders(<CustomerConsumer />);
    await waitFor(() => {
      expect(screen.getByTestId('count').textContent).toBe('0');
    });

    // Add via Redux
    act(() => {
      store.dispatch(addCustomer(SAMPLE_CUSTOMER));
    });
    expect(getCustomers()).toHaveLength(1);
    expect(getCustomers()[0].name).toBe('Acme Constructions');

    await flush();
    await waitFor(() => {
      expect(screen.getByTestId('count').textContent).toBe('1');
      expect(screen.getByTestId('names').textContent).toBe('Acme Constructions');
    });

    // Update via Redux
    act(() => {
      store.dispatch(
        updateCustomer({
          id: SAMPLE_CUSTOMER.id,
          data: { name: 'Acme Builders Pvt Ltd' },
        })
      );
    });
    expect(getCustomers()[0].name).toBe('Acme Builders Pvt Ltd');
    expect(getCustomers()[0].id).toBe(101);

    await flush();
    await waitFor(() => {
      expect(screen.getByTestId('names').textContent).toBe('Acme Builders Pvt Ltd');
    });

    // Delete via Redux
    act(() => {
      store.dispatch(deleteCustomer(SAMPLE_CUSTOMER.id));
    });
    expect(getCustomers()).toHaveLength(0);

    await flush();
    await waitFor(() => {
      expect(screen.getByTestId('count').textContent).toBe('0');
    });
  });

  test('external saveCustomers round-trip updates Redux without extra localStorage writes', async () => {
    const setItemSpy = jest.spyOn(Storage.prototype, 'setItem');

    saveCustomers([SAMPLE_CUSTOMER]);
    const writesBeforeFlush = setItemSpy.mock.calls.filter(
      ([key]) => key === KEYS.customers
    ).length;

    await flush();

    const writesAfterFlush = setItemSpy.mock.calls.filter(
      ([key]) => key === KEYS.customers
    ).length;

    expect(writesAfterFlush).toBe(writesBeforeFlush);
    expect(store.getState().customers.list).toHaveLength(1);
    expect(store.getState().customers.list[0].id).toBe(101);
    setItemSpy.mockRestore();
  });

  test('cross-tab native StorageEvent for billvault_customers syncs both Redux and AppContext', async () => {
    function CustomerListView() {
      const { customers } = useApp();
      return <div data-testid="cross-tab-names">{customers.map((c) => c.name).join(',')}</div>;
    }

    renderWithProviders(<CustomerListView />);

    const externalCustomers = [
      { ...SAMPLE_CUSTOMER, id: 202, name: 'Cross Tab Builders' },
    ];
    localStorage.setItem(KEYS.customers, JSON.stringify(externalCustomers));

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: KEYS.customers,
          newValue: JSON.stringify(externalCustomers),
          storageArea: localStorage,
        })
      );
    });

    await flush();

    expect(store.getState().customers.list.some((c) => c.id === 202)).toBe(true);
    await waitFor(() => {
      expect(screen.getByTestId('cross-tab-names').textContent).toBe('Cross Tab Builders');
    });
  });

  test('App.jsx preserves numeric customer id when updating via CustomerDetailsPage', async () => {
    localStorage.setItem(KEYS.customers, JSON.stringify([SAMPLE_CUSTOMER]));
    store.dispatch(setCustomers([SAMPLE_CUSTOMER]));

    const user = userEvent.setup();
    window.history.pushState({}, '', '/customers/101');
    try {
      render(
        <Provider store={store}>
          <ToastProvider>
            <AppProvider>
              <App />
            </AppProvider>
          </ToastProvider>
        </Provider>
      );

      expect(screen.getByRole('heading', { name: 'Acme Constructions' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /edit profile/i }));
      const nameInput = screen.getByLabelText(/customer \/ business name/i);
      await user.clear(nameInput);
      await user.type(nameInput, 'Acme Renovations');
      await user.click(screen.getByRole('button', { name: /save changes/i }));

      await flush();

      const stored = getCustomers();
      expect(stored).toHaveLength(1);
      expect(stored[0].name).toBe('Acme Renovations');
      expect(stored[0].id).toBe(101);
      expect(typeof stored[0].id).toBe('number');
      expect(store.getState().customers.list[0].id).toBe(101);
    } finally {
      window.history.pushState({}, '', '/');
    }
  });
});
