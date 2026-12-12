import { configureStore } from '@reduxjs/toolkit';
import productReducer, { setProducts } from './slices/productSlice';
import customerReducer, { setCustomers } from './slices/customerSlice';
import { KEYS, STORAGE_EVENT, getProducts, getCustomers } from '../services/storage';
import { getCloudSyncConfig, isCloudSyncEnabled } from './cloudSync';
import {
  upsertCustomerDb,
  deleteCustomerDb,
  upsertProductDb,
  updateProductWithIdChangeDb,
  deleteProductDb,
} from '../services/supabaseDb';

const cloudSyncMiddleware = (storeApi) => (next) => (action) => {
  const cloud = getCloudSyncConfig();
  let previousProductId = null;

  if (cloud?.userId && action.type === 'products/updateProduct') {
    const targetId = String(action.payload?.id);
    const prevItem = storeApi
      .getState()
      .products.list.find((item) => String(item.id) === targetId);
    previousProductId = prevItem ? prevItem.id : action.payload?.id;
  }

  const result = next(action);

  if (!cloud?.userId) {
    return result;
  }

  const handleSyncError = (err) => {
    cloud.onError?.(err?.message || 'Failed to sync changes to Supabase.');
  };

  if (action.type === 'customers/addCustomer') {
    const added = storeApi.getState().customers.list[0];
    if (added) {
      upsertCustomerDb(cloud.userId, added).catch(handleSyncError);
    }
  } else if (action.type === 'customers/updateCustomer') {
    const targetId = String(action.payload?.id);
    const updated = storeApi
      .getState()
      .customers.list.find((c) => String(c.id) === targetId);
    if (updated) {
      upsertCustomerDb(cloud.userId, updated).catch(handleSyncError);
    }
  } else if (action.type === 'customers/deleteCustomer') {
    deleteCustomerDb(cloud.userId, action.payload).catch(handleSyncError);
  } else if (action.type === 'products/addProduct') {
    const added = storeApi.getState().products.list[0];
    if (added) {
      upsertProductDb(cloud.userId, added).catch(handleSyncError);
    }
  } else if (action.type === 'products/updateProduct') {
    const updatedId = String(
      action.payload?.data?.sku || action.payload?.data?.id || action.payload?.id
    );
    const updated = storeApi
      .getState()
      .products.list.find((item) => String(item.id) === updatedId);
    if (updated) {
      updateProductWithIdChangeDb(cloud.userId, previousProductId, updated).catch(
        handleSyncError
      );
    }
  } else if (action.type === 'products/deleteProduct') {
    deleteProductDb(cloud.userId, action.payload).catch(handleSyncError);
  }

  return result;
};

export const store = configureStore({
  reducer: {
    products: productReducer,
    customers: customerReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(cloudSyncMiddleware),
  devTools: import.meta.env.DEV,
});

// Auto-sync Redux store with localStorage in Demo / local mode whenever products or customers change
if (typeof window !== 'undefined') {
  const handleStorageSync = (event) => {
    if (isCloudSyncEnabled()) return;

    const key = event.detail?.key ?? event.key;
    if (!key || key === KEYS.products) {
      store.dispatch(setProducts(getProducts()));
    }
    if (!key || key === KEYS.customers) {
      store.dispatch(setCustomers(getCustomers()));
    }
  };

  window.addEventListener(STORAGE_EVENT, handleStorageSync);
  window.addEventListener('storage', handleStorageSync);
}

export default store;
