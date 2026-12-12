import { act, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import { store } from '../store';
import { setCustomers, addCustomer } from '../store/slices/customerSlice';
import { setProducts, deleteProduct } from '../store/slices/productSlice';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { AppProvider, useApp } from '../context/AppContext';
import App from '../App';
import {
  mapBusinessFromDb,
  mapBusinessToDb,
  mapCustomerFromDb,
  mapCustomerToDb,
  mapInvoiceFromDb,
  mapInvoiceToDb,
  mapPaymentFromDb,
  mapPaymentToDb,
  mapProductFromDb,
  mapProductToDb,
} from '../services/supabaseDb';

function createMockSupabase({
  initialSession = null,
  signInResult = { data: { user: null, session: null }, error: null },
  signUpResult = { data: { user: null, session: null }, error: null },
  tables = {},
  shouldFailFetch = () => false,
} = {}) {
  const calls = {
    signInWithPassword: [],
    signUp: [],
    signOut: 0,
    upsert: [],
    delete: [],
  };

  let authListener = null;

  const mock = {
    calls,
    auth: {
      getSession: jest.fn(async () => ({ data: { session: initialSession }, error: null })),
      onAuthStateChange: jest.fn((cb) => {
        authListener = cb;
        return {
          data: {
            subscription: {
              unsubscribe: jest.fn(),
            },
          },
        };
      }),
      signInWithPassword: jest.fn(async (creds) => {
        calls.signInWithPassword.push(creds);
        if (signInResult.data?.session && authListener) {
          authListener('SIGNED_IN', signInResult.data.session);
        }
        return signInResult;
      }),
      signUp: jest.fn(async (payload) => {
        calls.signUp.push(payload);
        if (signUpResult.data?.session && authListener) {
          authListener('SIGNED_IN', signUpResult.data.session);
        }
        return signUpResult;
      }),
      signOut: jest.fn(async () => {
        calls.signOut += 1;
        if (authListener) {
          authListener('SIGNED_OUT', null);
        }
        return { error: null };
      }),
    },
    from: jest.fn((table) => {
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => {
          if (shouldFailFetch()) return { data: null, error: { message: 'Network timeout' } };
          return { data: tables[table] ?? null, error: null };
        },
        order: async () => {
          if (shouldFailFetch()) return { data: null, error: { message: 'Network timeout' } };
          return { data: Array.isArray(tables[table]) ? tables[table] : [], error: null };
        },
        upsert: jest.fn(async (payload) => {
          calls.upsert.push({ table, payload });
          return { error: null };
        }),
        delete: () => {
          const filters = {};
          const delBuilder = {
            eq: (col, val) => {
              filters[col] = val;
              if (col === 'id') {
                calls.delete.push({ table, filters });
                return Promise.resolve({ error: null });
              }
              return delBuilder;
            },
          };
          return delBuilder;
        },
      };
      return builder;
    }),
  };

  return mock;
}

function renderFullApp(route = '/') {
  window.history.pushState({}, '', route);
  return render(
    <Provider store={store}>
      <ToastProvider>
        <AuthProvider>
          <AppProvider>
            <App />
          </AppProvider>
        </AuthProvider>
      </ToastProvider>
    </Provider>
  );
}

describe('Supabase Postgres REST mappers & Auth/Cloud Sync', () => {
  beforeEach(() => {
    store.dispatch(setCustomers([]));
    store.dispatch(setProducts([]));
  });

  afterEach(() => {
    window.history.pushState({}, '', '/');
  });

  test('maps BillVault entities cleanly to and from Postgres rows', () => {
    const bizDb = mapBusinessToDb(
      'u1',
      { name: 'Apex Infra', email: 'a@apex.in', phone: '9876543210', address: 'Plot 1', gstin: '04AAA', upiId: 'apex@okaxis' },
      { currency: 'INR' }
    );
    expect(bizDb.upi_id).toBe('apex@okaxis');
    expect(mapBusinessFromDb(bizDb)).toEqual({
      name: 'Apex Infra',
      email: 'a@apex.in',
      phone: '9876543210',
      address: 'Plot 1',
      gstin: '04AAA',
      upiId: 'apex@okaxis',
    });

    const custDb = mapCustomerToDb('u1', { id: 1712000001, name: 'Skyline', phone: '9814123456' });
    expect(custDb.id).toBe('1712000001');
    expect(mapCustomerFromDb(custDb).id).toBe(1712000001);

    const prodDb = mapProductToDb('u1', { id: 'SKU-1', sku: 'SKU-1', name: 'Crane Service', type: 'Service', hsnSac: '9954', price: '1800', gst: '18', stock: null });
    expect(prodDb.stock).toBeNull();
    expect(mapProductFromDb(prodDb)).toMatchObject({ id: 'SKU-1', hsnSac: '9954', price: 1800, stock: null });

    const invDb = mapInvoiceToDb('u1', { id: 'INV-0001', customerId: 1712000001, customerName: 'Skyline', date: '2026-10-01', dueDate: '2026-10-15', items: [{ id: 1, description: 'Cement', quantity: 2, price: 380 }], subtotal: 760, tax: 18, discount: 0, total: 896.8, status: 'PENDING' });
    expect(invDb.customer_id).toBe('1712000001');
    expect(mapInvoiceFromDb(invDb)).toMatchObject({ id: 'INV-0001', customerId: 1712000001, total: 896.8 });

    const payDb = mapPaymentToDb('u1', { id: 'PAY-1', invoiceId: 'INV-0001', amount: 500, method: 'UPI', date: '2026-10-05' });
    expect(mapPaymentFromDb(payDb)).toEqual({ id: 'PAY-1', invoiceId: 'INV-0001', amount: 500, method: 'UPI', date: '2026-10-05' });
  });

  test('redirects protected routes to /auth when logged out, while keeping /pay public', async () => {
    globalThis.__BILLVAULT_SUPABASE_CLIENT__ = createMockSupabase({ initialSession: null });

    renderFullApp('/dashboard');
    expect(await screen.findByRole('heading', { name: /sign in to billvault/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /create account/i })).toBeInTheDocument();
    expect(screen.queryByText(/cloud sync active/i)).toBeNull();
    expect(screen.queryByText(/local demo mode/i)).toBeNull();

    renderFullApp('/pay?pa=cloud%40okaxis&pn=CloudBiz&am=250.00&tn=Invoice%20INV-0001');
    expect(await screen.findByText('CloudBiz')).toBeInTheDocument();
    expect(screen.getByText('₹250.00')).toBeInTheDocument();
  });

  test('redirects protected URLs like /invoices and /reports to /auth even when Supabase env vars are missing', async () => {
    delete globalThis.__BILLVAULT_SUPABASE_CLIENT__;

    const firstRender = renderFullApp('/invoices');
    expect(await screen.findByRole('heading', { name: /sign in to billvault/i })).toBeInTheDocument();
    expect(screen.queryByText(/local demo mode/i)).toBeNull();
    firstRender.unmount();

    renderFullApp('/reports');
    expect(await screen.findByRole('heading', { name: /sign in to billvault/i })).toBeInTheDocument();
  });

  test('shows error banner on failed login and confirms email notice on sign up without session', async () => {
    const user = userEvent.setup();
    globalThis.__BILLVAULT_SUPABASE_CLIENT__ = createMockSupabase({
      initialSession: null,
      signInResult: { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } },
      signUpResult: { data: { user: { id: 'u2', email: 'new@biz.in' }, session: null }, error: null },
    });

    renderFullApp('/auth');
    await screen.findByRole('heading', { name: /sign in to billvault/i });

    await user.type(screen.getByLabelText(/email address/i), 'test@biz.in');
    await user.type(screen.getByLabelText(/^password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /sign in to workspace/i }));

    const alerts = await screen.findAllByText('Invalid login credentials');
    expect(alerts.length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('tab', { name: /create account/i }));
    await user.type(screen.getByLabelText(/business name/i), 'Nova Infra');
    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/^password/i);
    await user.clear(emailInput);
    await user.type(emailInput, 'new@biz.in');
    await user.clear(passwordInput);
    await user.type(passwordInput, 'secret123');
    await user.type(screen.getByLabelText(/confirm password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /create workspace/i }));

    const notices = await screen.findAllByText(/check your email inbox to confirm your address/i);
    expect(notices.length).toBeGreaterThanOrEqual(1);
  });

  test('Demo Workspace button enters local mode without blocking on Supabase Auth', async () => {
    const user = userEvent.setup();
    globalThis.__BILLVAULT_SUPABASE_CLIENT__ = createMockSupabase({ initialSession: null });

    renderFullApp('/auth');
    await screen.findByRole('heading', { name: /sign in to billvault/i });

    await user.click(screen.getByRole('button', { name: /continue with demo workspace/i }));
    expect(await screen.findByText('Demo Workspace')).toBeInTheDocument();
  });

  test('hydrates workspace from Supabase on sign-in, syncs Redux mutations, and retries on fetch error', async () => {
    const mockSession = {
      user: {
        id: 'user-123',
        email: 'owner@cloudinfra.in',
        user_metadata: { business_name: 'Cloud Infra Pvt Ltd' },
      },
    };

    let failFetch = true;
    const baseMock = createMockSupabase({
      initialSession: mockSession,
      shouldFailFetch: () => failFetch,
      tables: {
        business_profiles: {
          user_id: 'user-123',
          name: 'Cloud Infra Pvt Ltd',
          email: 'owner@cloudinfra.in',
          phone: '9876543210',
          address: 'Sector 17',
          gstin: '04AABCC1234F1Z2',
          upi_id: 'cloud@okicici',
          settings: { currency: 'INR', taxPreference: 'exclusive', theme: 'light' },
        },
        customers: [
          {
            user_id: 'user-123',
            id: '501',
            name: 'Metro Builders',
            email: 'metro@test.in',
            phone: '9811112222',
            gstin: '',
            address: 'Delhi',
          },
        ],
        products: [
          {
            user_id: 'user-123',
            id: 'PROD-99',
            sku: 'PROD-99',
            name: 'Steel Beam',
            type: 'Product',
            hsn_sac: '7214',
            price: 1200,
            gst: 18,
            category: 'Steel',
            stock: 10,
            description: '',
            status: 'Active',
          },
        ],
        invoices: [
          {
            user_id: 'user-123',
            id: 'INV-9001',
            customer_id: '501',
            customer_name: 'Metro Builders',
            customer_phone: '9811112222',
            customer_email: 'metro@test.in',
            customer_address: 'Delhi',
            date: '2026-11-01',
            due_date: '2026-11-30',
            items: [{ id: 1, description: 'Steel Beam', quantity: 1, price: 1200 }],
            subtotal: 1200,
            tax: 18,
            discount: 0,
            total: 1416,
            status: 'PENDING',
          },
        ],
        payments: [],
      },
    });

    globalThis.__BILLVAULT_SUPABASE_CLIENT__ = baseMock;

    const user = userEvent.setup();
    renderFullApp('/dashboard');

    expect(await screen.findByText(/could not sync cloud workspace/i)).toBeInTheDocument();

    failFetch = false;
    await user.click(screen.getByRole('button', { name: /retry sync/i }));

    expect(await screen.findByText('Cloud Infra Pvt Ltd')).toBeInTheDocument();
    expect(screen.getByText('Metro Builders')).toBeInTheDocument();

    await act(async () => {
      store.dispatch(addCustomer({ id: 502, name: 'Zenith Homes', phone: '9822223333' }));
      store.dispatch(deleteProduct('PROD-99'));
    });

    await waitFor(() => {
      expect(baseMock.calls.upsert.some((u) => u.table === 'customers' && u.payload.name === 'Zenith Homes')).toBe(true);
      expect(baseMock.calls.delete.some((d) => d.table === 'products' && d.filters.id === 'PROD-99')).toBe(true);
    });

    // Cloud writes should NOT overwrite Demo localStorage customers/products
    expect(localStorage.getItem('billvault_customers')).toBeNull();

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    await waitFor(() => {
      expect(baseMock.calls.signOut).toBe(1);
    });
  });

  test('syncs addInvoice, addPayment, setBusinessProfile, and loadDemoData to Supabase in Cloud Mode', async () => {
    const mockSession = {
      user: {
        id: 'user-cloud-ops',
        email: 'ops@cloud.in',
        user_metadata: { business_name: 'Cloud Ops' },
      },
    };
    const mock = createMockSupabase({
      initialSession: mockSession,
      tables: {
        business_profiles: {
          user_id: 'user-cloud-ops',
          name: 'Cloud Ops',
          email: 'ops@cloud.in',
          phone: '9876543210',
          address: 'Plot 5',
          gstin: '04AABCC1234F1Z2',
          upi_id: 'ops@okaxis',
          settings: { currency: 'INR', taxPreference: 'exclusive', theme: 'light' },
        },
        customers: [],
        products: [],
        invoices: [],
        payments: [],
      },
    });
    globalThis.__BILLVAULT_SUPABASE_CLIENT__ = mock;

    let latestCtx = null;
    function Probe() {
      latestCtx = useApp();
      return <div>{latestCtx.workspaceLoading ? 'loading' : `inv:${latestCtx.invoices.length}`}</div>;
    }

    render(
      <Provider store={store}>
        <ToastProvider>
          <AuthProvider>
            <AppProvider>
              <Probe />
            </AppProvider>
          </AuthProvider>
        </ToastProvider>
      </Provider>
    );

    expect(await screen.findByText('inv:0')).toBeInTheDocument();

    await act(async () => {
      latestCtx.addInvoice({ id: 'INV-5001', customerId: '1', total: 1000, status: 'PENDING' });
      latestCtx.addPayment({ id: 'PAY-5001', invoiceId: 'INV-5001', amount: 1000, method: 'UPI', date: '2026-12-01' });
      latestCtx.setBusinessProfile({
        name: 'Cloud Ops Updated',
        email: 'ops@cloud.in',
        phone: '9876543210',
        address: 'Plot 5',
        gstin: '04AABCC1234F1Z2',
        upiId: 'ops@okaxis',
      });
    });

    await waitFor(() => {
      expect(mock.calls.upsert.some((u) => u.table === 'invoices' && u.payload.id === 'INV-5001')).toBe(true);
      expect(mock.calls.upsert.some((u) => u.table === 'payments' && u.payload.id === 'PAY-5001')).toBe(true);
      expect(mock.calls.upsert.some((u) => u.table === 'business_profiles' && u.payload.name === 'Cloud Ops Updated')).toBe(true);
    });

    await act(async () => {
      await latestCtx.loadDemoData();
    });

    await waitFor(() => {
      expect(latestCtx.invoices.length).toBeGreaterThan(0);
      expect(latestCtx.customers.length).toBeGreaterThan(0);
    });
  });
});
