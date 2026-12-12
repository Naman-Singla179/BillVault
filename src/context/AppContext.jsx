// One shared place for all BillVault data.
// In Demo Mode / tests, localStorage stays the source of truth and STORAGE_EVENT
// keeps pages in sync. When signed into Supabase, Postgres REST API is the
// source of truth while keeping the exact same React/Redux interface.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  KEYS,
  STORAGE_EVENT,
  STORAGE_ERROR_EVENT,
  getCustomers,
  getInvoices,
  saveInvoices,
  getPayments,
  savePayments,
  getProducts,
  getBusiness,
  saveBusiness,
  getSettings,
  saveSettings,
} from "../services/storage";
import { reconcileInvoices } from "../utils/paymentUtils";
import { useToast } from "./ToastContext";
import { useAuth } from "./AuthContext";
import {
  CONSTRUCTION_DEMO_BUSINESS,
  CONSTRUCTION_DEMO_CUSTOMERS,
  CONSTRUCTION_DEMO_INVOICES,
  CONSTRUCTION_DEMO_PAYMENTS,
  CONSTRUCTION_DEMO_PRODUCTS,
  CONSTRUCTION_DEMO_SETTINGS,
  loadConstructionDemoData,
} from "../services/demoData";
import {
  bulkUpsertInvoicesDb,
  deleteInvoiceDb,
  deletePaymentDb,
  fetchWorkspaceData,
  seedDemoWorkspaceDb,
  upsertBusinessProfileDb,
  upsertInvoiceDb,
  upsertPaymentDb,
} from "../services/supabaseDb";
import { store } from "../store";
import { setCustomers as setReduxCustomers } from "../store/slices/customerSlice";
import { setProducts as setReduxProducts } from "../store/slices/productSlice";
import { setCloudSyncConfig } from "../store/cloudSync";

const AppContext = createContext(null);

// ids can be numbers (customers) or strings (invoice dropdown values)
function sameId(a, b) {
  return String(a) === String(b);
}

export function AppProvider({ children }) {
  const [customers, setCustomers] = useState(getCustomers);
  const [invoices, setInvoices] = useState(getInvoices);
  const [payments, setPayments] = useState(getPayments);
  const [products, setProducts] = useState(getProducts);
  const [businessProfile, setBusinessState] = useState(getBusiness);
  const [settings, setSettingsState] = useState(getSettings);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState("");
  const [syncTrigger, setSyncTrigger] = useState(0);

  const toast = useToast();
  const { user, isCloudMode } = useAuth();
  const userId = user?.id || null;
  const effectiveWorkspaceLoading = Boolean(isCloudMode && userId) && workspaceLoading;
  const effectiveWorkspaceError = isCloudMode && userId ? workspaceError : "";

  // Refs keep imperative callbacks up to date without violating React StrictMode purity rules.
  const invoicesRef = useRef(invoices);
  const paymentsRef = useRef(payments);
  const businessRef = useRef(businessProfile);
  const settingsRef = useRef(settings);
  const loadedCloudUserRef = useRef(null);
  const shownStorageErrors = useRef(new Set());

  useEffect(() => {
    invoicesRef.current = invoices;
  }, [invoices]);

  useEffect(() => {
    paymentsRef.current = payments;
  }, [payments]);

  useEffect(() => {
    businessRef.current = businessProfile;
  }, [businessProfile]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Sync Redux -> AppContext state when cloud sync is active (since localStorage events are skipped in cloud mode).
  useEffect(() => {
    if (!isCloudMode || !userId) {
      setCloudSyncConfig(null);
      return undefined;
    }

    setCloudSyncConfig({
      userId,
      onError: (msg) => toast.error(msg),
    });

    let prevCustomers = store.getState().customers.list;
    let prevProducts = store.getState().products.list;

    const unsubscribe = store.subscribe(() => {
      const state = store.getState();
      if (state.customers.list !== prevCustomers) {
        prevCustomers = state.customers.list;
        setCustomers(state.customers.list);
      }
      if (state.products.list !== prevProducts) {
        prevProducts = state.products.list;
        setProducts(state.products.list);
      }
    });

    return () => {
      unsubscribe();
      setCloudSyncConfig(null);
    };
  }, [isCloudMode, userId, toast]);

  // Load workspace from Supabase Postgres when signed in, or localStorage in Demo / Test mode.
  useEffect(() => {
    let cancelled = false;

    if (!isCloudMode || !userId) {
      const wasCloud = loadedCloudUserRef.current !== null;
      loadedCloudUserRef.current = null;
      setCloudSyncConfig(null);

      const isTestEnv =
        typeof globalThis !== "undefined" &&
        (globalThis.process?.env?.NODE_ENV === "test" ||
          Boolean(globalThis.__BILLVAULT_DISABLE_AUTO_SEED__));

      if (!isTestEnv) {
        const existingCust = getCustomers();
        const existingInv = getInvoices();
        if (existingCust.length === 0 && existingInv.length === 0) {
          loadConstructionDemoData(false);
        }
      }

      if (wasCloud) {
        queueMicrotask(() => {
          if (!cancelled) {
            window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { key: null } }));
          }
        });
      }

      return () => {
        cancelled = true;
      };
    }

    async function hydrateCloudWorkspace() {
      setWorkspaceLoading(true);
      setWorkspaceError("");

      try {
        const data = await fetchWorkspaceData(userId);
        if (cancelled) return;

        let resolvedProfile = data.businessProfile;
        const resolvedSettings = data.settings || getSettings();

        if (!data.hasBusinessRow) {
          resolvedProfile = {
            name: user?.user_metadata?.business_name || "My Business",
            email: user?.email || "",
            phone: "",
            address: "",
            gstin: "",
            upiId: "",
          };
          await upsertBusinessProfileDb(userId, resolvedProfile, resolvedSettings);
          if (cancelled) return;
        }

        invoicesRef.current = data.invoices;
        paymentsRef.current = data.payments;
        businessRef.current = resolvedProfile;
        settingsRef.current = resolvedSettings;
        loadedCloudUserRef.current = userId;

        setCustomers(data.customers);
        setProducts(data.products);
        setInvoices(data.invoices);
        setPayments(data.payments);
        setBusinessState(resolvedProfile);
        setSettingsState(resolvedSettings);

        store.dispatch(setReduxCustomers(data.customers));
        store.dispatch(setReduxProducts(data.products));
      } catch (err) {
        if (cancelled) return;
        const message = err?.message || "Failed to load your cloud workspace from Supabase.";
        setWorkspaceError(message);
        toast.error(message);
      } finally {
        if (!cancelled) {
          setWorkspaceLoading(false);
        }
      }
    }

    hydrateCloudWorkspace();

    return () => {
      cancelled = true;
    };
  }, [isCloudMode, userId, user, syncTrigger, toast]);

  // Listen for localStorage mutations when running in Demo / local / test mode.
  useEffect(() => {
    if (isCloudMode && userId) {
      return undefined;
    }

    const refreshers = {
      [KEYS.customers]: () => setCustomers(getCustomers()),
      [KEYS.invoices]: () => {
        const next = getInvoices();
        invoicesRef.current = next;
        setInvoices(next);
      },
      [KEYS.payments]: () => {
        const next = getPayments();
        paymentsRef.current = next;
        setPayments(next);
      },
      [KEYS.products]: () => setProducts(getProducts()),
      [KEYS.business]: () => {
        const next = getBusiness();
        businessRef.current = next;
        setBusinessState(next);
      },
      [KEYS.settings]: () => {
        const next = getSettings();
        settingsRef.current = next;
        setSettingsState(next);
      },
    };

    function refreshAll() {
      Object.values(refreshers).forEach((refresh) => refresh());
    }

    function handleChange(event) {
      const key = event.detail?.key ?? event.key;
      if (key && refreshers[key]) {
        refreshers[key]();
      } else if (!key) {
        refreshAll();
      }
    }

    refreshAll();
    window.addEventListener(STORAGE_EVENT, handleChange);
    window.addEventListener("storage", handleChange);

    return () => {
      window.removeEventListener(STORAGE_EVENT, handleChange);
      window.removeEventListener("storage", handleChange);
    };
  }, [isCloudMode, userId]);

  // Reconcile invoice statuses when invoices or payments change.
  useEffect(() => {
    if (effectiveWorkspaceLoading) return undefined;
    if (isCloudMode && loadedCloudUserRef.current !== userId) return undefined;

    const diffs = reconcileInvoices(invoices, payments);
    if (diffs.length === 0) return undefined;

    const diffMap = new Map(diffs.map((d) => [String(d.id), d.status]));
    const changedInvoices = [];
    const updatedInvoices = invoices.map((inv) => {
      const newStatus = diffMap.get(String(inv.id));
      if (!newStatus) return inv;
      const updated = { ...inv, status: newStatus };
      changedInvoices.push(updated);
      return updated;
    });

    if (isCloudMode && userId) {
      let cancelled = false;
      queueMicrotask(() => {
        if (cancelled) return;
        invoicesRef.current = updatedInvoices;
        setInvoices(updatedInvoices);
        bulkUpsertInvoicesDb(userId, changedInvoices).catch((err) =>
          toast.error(err?.message || "Failed to sync invoice statuses.")
        );
      });
      return () => {
        cancelled = true;
      };
    }

    saveInvoices(updatedInvoices);
    return undefined;
  }, [invoices, payments, effectiveWorkspaceLoading, isCloudMode, userId, toast]);

  // Listen for storage errors and show a friendly toast once per type+key.
  useEffect(() => {
    function handleStorageError(event) {
      const { key, type } = event.detail ?? {};
      const dedupKey = `${type}:${key}`;
      if (shownStorageErrors.current.has(dedupKey)) return;
      shownStorageErrors.current.add(dedupKey);

      if (type === "write") {
        toast.error(
          "Couldn't save your changes. Your browser storage may be full."
        );
      } else if (type === "read") {
        toast.warning(
          "Some saved data couldn't be read, so defaults are being shown."
        );
      }
    }

    window.addEventListener(STORAGE_ERROR_EVENT, handleStorageError);
    return () => {
      window.removeEventListener(STORAGE_ERROR_EVENT, handleStorageError);
    };
  }, [toast]);

  // ---- Invoices ----
  const addInvoice = useCallback(
    (data) => {
      const invoice = { id: `INV-${Date.now()}`, ...data };
      if (isCloudMode && userId) {
        const next = [...invoicesRef.current, invoice];
        invoicesRef.current = next;
        setInvoices(next);
        upsertInvoiceDb(userId, invoice).catch((err) =>
          toast.error(err?.message || "Failed to save invoice to cloud.")
        );
      } else {
        saveInvoices([...getInvoices(), invoice]);
      }
      return invoice;
    },
    [isCloudMode, userId, toast]
  );

  const updateInvoice = useCallback(
    (id, data) => {
      if (isCloudMode && userId) {
        let updatedTarget = null;
        const next = invoicesRef.current.map((i) => {
          if (!sameId(i.id, id)) return i;
          updatedTarget = { ...i, ...data };
          return updatedTarget;
        });
        invoicesRef.current = next;
        setInvoices(next);
        if (updatedTarget) {
          upsertInvoiceDb(userId, updatedTarget).catch((err) =>
            toast.error(err?.message || "Failed to update invoice in cloud.")
          );
        }
      } else {
        saveInvoices(
          getInvoices().map((i) => (sameId(i.id, id) ? { ...i, ...data } : i))
        );
      }
    },
    [isCloudMode, userId, toast]
  );

  const deleteInvoice = useCallback(
    (id) => {
      if (isCloudMode && userId) {
        const next = invoicesRef.current.filter((i) => !sameId(i.id, id));
        invoicesRef.current = next;
        setInvoices(next);
        deleteInvoiceDb(userId, id).catch((err) =>
          toast.error(err?.message || "Failed to delete invoice from cloud.")
        );
      } else {
        saveInvoices(getInvoices().filter((i) => !sameId(i.id, id)));
      }
    },
    [isCloudMode, userId, toast]
  );

  // ---- Payments ----
  const addPayment = useCallback(
    (data) => {
      const payment = { id: `PAY${Date.now()}`, ...data };
      if (isCloudMode && userId) {
        const next = [...paymentsRef.current, payment];
        paymentsRef.current = next;
        setPayments(next);
        upsertPaymentDb(userId, payment).catch((err) =>
          toast.error(err?.message || "Failed to save payment to cloud.")
        );
      } else {
        savePayments([...getPayments(), payment]);
      }
      return payment;
    },
    [isCloudMode, userId, toast]
  );

  const updatePayment = useCallback(
    (id, data) => {
      if (isCloudMode && userId) {
        let updatedTarget = null;
        const next = paymentsRef.current.map((p) => {
          if (!sameId(p.id, id)) return p;
          updatedTarget = { ...p, ...data };
          return updatedTarget;
        });
        paymentsRef.current = next;
        setPayments(next);
        if (updatedTarget) {
          upsertPaymentDb(userId, updatedTarget).catch((err) =>
            toast.error(err?.message || "Failed to update payment in cloud.")
          );
        }
      } else {
        savePayments(
          getPayments().map((p) => (sameId(p.id, id) ? { ...p, ...data } : p))
        );
      }
    },
    [isCloudMode, userId, toast]
  );

  const deletePayment = useCallback(
    (id) => {
      if (isCloudMode && userId) {
        const next = paymentsRef.current.filter((p) => !sameId(p.id, id));
        paymentsRef.current = next;
        setPayments(next);
        deletePaymentDb(userId, id).catch((err) =>
          toast.error(err?.message || "Failed to delete payment from cloud.")
        );
      } else {
        savePayments(getPayments().filter((p) => !sameId(p.id, id)));
      }
    },
    [isCloudMode, userId, toast]
  );

  // ---- Business profile and settings ----
  const setBusinessProfile = useCallback(
    (data) => {
      if (!data || Object.keys(data).length === 0) return;
      if (isCloudMode && userId) {
        businessRef.current = data;
        setBusinessState(data);
        upsertBusinessProfileDb(userId, data, settingsRef.current).catch((err) =>
          toast.error(err?.message || "Failed to save business profile to cloud.")
        );
      } else {
        saveBusiness(data);
      }
    },
    [isCloudMode, userId, toast]
  );

  const updateSettings = useCallback(
    (changes) => {
      if (isCloudMode && userId) {
        const nextSettings = { ...settingsRef.current, ...changes };
        settingsRef.current = nextSettings;
        setSettingsState(nextSettings);
        upsertBusinessProfileDb(userId, businessRef.current, nextSettings).catch((err) =>
          toast.error(err?.message || "Failed to save settings to cloud.")
        );
      } else {
        saveSettings({ ...getSettings(), ...changes });
      }
    },
    [isCloudMode, userId, toast]
  );

  const loadDemoData = useCallback(async () => {
    if (isCloudMode && userId) {
      try {
        const dataset = {
          business: CONSTRUCTION_DEMO_BUSINESS,
          settings: CONSTRUCTION_DEMO_SETTINGS,
          customers: CONSTRUCTION_DEMO_CUSTOMERS,
          products: CONSTRUCTION_DEMO_PRODUCTS,
          invoices: CONSTRUCTION_DEMO_INVOICES,
          payments: CONSTRUCTION_DEMO_PAYMENTS,
        };
        await seedDemoWorkspaceDb(userId, dataset);

        invoicesRef.current = dataset.invoices;
        paymentsRef.current = dataset.payments;
        businessRef.current = dataset.business;
        settingsRef.current = dataset.settings;

        setCustomers(dataset.customers);
        setProducts(dataset.products);
        setInvoices(dataset.invoices);
        setPayments(dataset.payments);
        setBusinessState(dataset.business);
        setSettingsState(dataset.settings);

        store.dispatch(setReduxCustomers(dataset.customers));
        store.dispatch(setReduxProducts(dataset.products));
        toast.success("Sample construction data loaded into your cloud workspace.");
        return true;
      } catch (err) {
        toast.error(err?.message || "Failed to load demo data into Supabase.");
        return false;
      }
    }
    return loadConstructionDemoData(true);
  }, [isCloudMode, userId, toast]);

  const refreshWorkspace = useCallback(() => {
    setSyncTrigger((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({
      customers,
      invoices,
      payments,
      products,
      businessProfile,
      settings,
      workspaceLoading: effectiveWorkspaceLoading,
      workspaceError: effectiveWorkspaceError,
      refreshWorkspace,

      getCustomerById: (id) => customers.find((c) => sameId(c.id, id)),
      getInvoiceById: (id) => invoices.find((i) => sameId(i.id, id)),
      getInvoicePayments: (invoiceId) =>
        payments.filter((p) => sameId(p.invoiceId, invoiceId)),

      // Customers and products are mutated exclusively through their Redux slices.
      // AppContext.customers and AppContext.products are read-only mirrors.
      addInvoice,
      updateInvoice,
      deleteInvoice,
      addPayment,
      updatePayment,
      deletePayment,
      setBusinessProfile,
      updateSettings,
      loadDemoData,
    }),
    [
      customers,
      invoices,
      payments,
      products,
      businessProfile,
      settings,
      effectiveWorkspaceLoading,
      effectiveWorkspaceError,
      refreshWorkspace,
      addInvoice,
      updateInvoice,
      deleteInvoice,
      addPayment,
      updatePayment,
      deletePayment,
      setBusinessProfile,
      updateSettings,
      loadDemoData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook is exported next to its provider on purpose
export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used inside <AppProvider>");
  }
  return context;
}
