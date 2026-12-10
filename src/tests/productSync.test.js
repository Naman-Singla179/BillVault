/**
 * productSync.test.js
 *
 * Tests that localStorage, Redux and AppContext stay in sync after the
 * storage.js fix (STORAGE_EVENT dispatched via queueMicrotask so it
 * never fires inside a Redux reducer).
 *
 * Step 1: prove the bug is fixed (the error no longer occurs).
 * Steps 2-N: post-fix behaviour contracts.
 */

import { act, screen, waitFor } from '@testing-library/react';
import { store } from '../store/index';
import {
  addProduct,
  setProducts,
} from '../store/slices/productSlice';
import {
  saveProducts,
  KEYS,
} from '../services/storage';
import { renderWithProviders } from './testUtils';
import { useApp } from '../context/AppContext';

// ─── helpers ────────────────────────────────────────────────────────────────

function resetStore() {
  store.dispatch(setProducts([]));
}

/** Flush queueMicrotask callbacks + one event-loop tick, wrapped in act */
async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const SAMPLE = {
  id: 'PROD-TEST-1',
  name: 'Test Widget',
  type: 'Product',
  price: 100,
  gst: 18,
  category: 'Testing',
  stock: 10,
  description: 'A test product',
  status: 'Active',
};

// ─── Step 1: bug is fixed ────────────────────────────────────────────────────

describe('Step 1 – "you may not call store.getState() while reducer is executing" is fixed', () => {
  let errorMessages;
  let consoleErrorSpy;

  beforeEach(() => {
    localStorage.clear();
    resetStore();
    errorMessages = [];
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation((...args) => {
      errorMessages.push(args.map(String).join(' '));
    });
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  test('dispatching addProduct does NOT trigger an illegal-dispatch error', async () => {
    // Before the fix:
    //   addProduct reducer → saveProducts() → safeSet() →
    //   synchronous window.dispatchEvent(STORAGE_EVENT) →
    //   handleStorageSync in store/index.js calls store.dispatch() AND store.getState() →
    //   Redux throws "You may not call store.getState() while the reducer is executing"
    //   This error surfaces in console.error (via jsdom's window error handler).
    //
    // After the fix (STORAGE_EVENT via queueMicrotask):
    //   The listener fires AFTER the reducer completes → no error.
    expect(() => {
      store.dispatch(addProduct(SAMPLE));
    }).not.toThrow();

    await flush();

    const hasIllegalDispatch = errorMessages.some((msg) =>
      msg.toLowerCase().includes('reducer') ||
      msg.toLowerCase().includes('dispatching') ||
      msg.toLowerCase().includes('getstate')
    );
    expect(hasIllegalDispatch).toBe(false);
  });
});

// ─── Steps 2-N: post-fix behaviour contracts ─────────────────────────────────

describe('productSync – post-fix behaviour', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  // ── 2a. Redux addProduct → localStorage updated ─────────────────────────

  test('dispatching addProduct persists to localStorage', async () => {
    store.dispatch(addProduct(SAMPLE));
    await flush();

    // Read the raw value — avoids getProducts() defaulting to DEFAULT_PRODUCTS.
    const stored = JSON.parse(localStorage.getItem(KEYS.products) || '[]');
    expect(stored.some((p) => p.id === SAMPLE.id)).toBe(true);
  });

  // ── 2b. Redux state reflects the add ────────────────────────────────────

  test('after addProduct, Redux state contains the new product', async () => {
    store.dispatch(addProduct(SAMPLE));
    await flush();

    expect(store.getState().products.list.some((p) => p.id === SAMPLE.id)).toBe(true);
  });

  // ── 3. External saveProducts → Redux updated via STORAGE_EVENT listener ─

  test('calling saveProducts directly updates Redux after microtasks', async () => {
    const externalList = [{ ...SAMPLE, id: 'PROD-EXT-1', name: 'External Product' }];
    saveProducts(externalList);
    await flush();

    expect(store.getState().products.list.some((p) => p.id === 'PROD-EXT-1')).toBe(true);
  });

  // ── 4. No extra localStorage writes from the STORAGE_EVENT round-trip ──

  test('the STORAGE_EVENT round-trip does not trigger extra localStorage writes', async () => {
    // saveProducts() → queueMicrotask(STORAGE_EVENT) → handleStorageSync fires →
    // store.dispatch(setProducts(...)). setProducts does NOT call saveProducts(),
    // so there must be no extra localStorage.setItem call after the event fires.
    const setItemSpy = jest.spyOn(Storage.prototype, 'setItem');

    saveProducts([SAMPLE]);
    const writesBeforeFlush = setItemSpy.mock.calls.filter(
      ([key]) => key === KEYS.products
    ).length;

    await flush();

    const writesAfterFlush = setItemSpy.mock.calls.filter(
      ([key]) => key === KEYS.products
    ).length;

    expect(writesAfterFlush).toBe(writesBeforeFlush);
    setItemSpy.mockRestore();
  });

  // ── 5. Native "storage" event updates Redux ──────────────────────────────

  test('a native window storage event for billvault_products updates Redux', async () => {
    const externalList = [{ ...SAMPLE, id: 'PROD-NATIVE-1', name: 'From Another Tab' }];

    localStorage.setItem(KEYS.products, JSON.stringify(externalList));
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: KEYS.products,
        newValue: JSON.stringify(externalList),
        storageArea: localStorage,
      })
    );

    await flush();

    expect(store.getState().products.list.some((p) => p.id === 'PROD-NATIVE-1')).toBe(true);
  });

  // ── 6. Store isolation ───────────────────────────────────────────────────

  test('Redux store starts clean after beforeEach reset', () => {
    // resetStore dispatches setProducts([]) so the list must be empty.
    // Note: getProducts() returns DEFAULT_PRODUCTS when the localStorage key is absent,
    // so we check Redux state directly rather than calling getProducts().
    expect(store.getState().products.list).toHaveLength(0);
  });

  // ── 7. AppContext products mirror reflects Redux writes ──────────────────

  test('AppContext products mirror reflects addProduct after microtasks', async () => {
    function ProductCount() {
      const { products } = useApp();
      return <div data-testid="count">{products.length}</div>;
    }

    // Seed Redux and localStorage with the same single product so they're in sync.
    // We write directly to localStorage (no queueMicrotask event yet) and then
    // tell Redux via setProducts (which is a pure reducer with no side effects).
    localStorage.setItem(KEYS.products, JSON.stringify([SAMPLE]));
    store.dispatch(setProducts([SAMPLE]));

    renderWithProviders(<ProductCount />);

    // AppContext initialises from localStorage (useState initialiser) → shows 1.
    await waitFor(() => {
      expect(screen.getByTestId('count').textContent).toBe('1');
    });

    // Now add a second product via Redux:
    //   addProduct reducer → state.list.unshift(PROD-TEST-2) [Redux now has 2 items]
    //   → saveProducts([PROD-TEST-2, PROD-TEST-1]) → queueMicrotask(STORAGE_EVENT)
    //   → AppContext handleChange → setProducts(getProducts()) → re-render with 2 items.
    store.dispatch(addProduct({ ...SAMPLE, id: 'PROD-TEST-2', name: 'Second' }));
    await flush();

    await waitFor(() => {
      expect(screen.getByTestId('count').textContent).toBe('2');
    });
  });
});
