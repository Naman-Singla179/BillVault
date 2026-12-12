import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { useAuth } from './context/AuthContext'
import { useApp } from './context/AppContext'
import { addCustomer, updateCustomer, deleteCustomer } from './store/slices/customerSlice'
import ErrorBoundary from './components/common/ErrorBoundary'
import PageLayout from './components/layout/PageLayout'
import LandingPage from './pages/LandingPage'
import AuthPage from './pages/AuthPage'
import DashboardPage from './pages/DashboardPage'
import NotFoundPage from './pages/NotFoundPage'
import PayLinkPage from './pages/PayLinkPage'

import CustomersPage from './pages/CustomersPage'
import CustomerDetailsPage from './pages/CustomerDetailsPage'

// Lazy-load secondary workspace routes so initial routes stay lightweight
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const Invoices = lazy(() => import('./pages/Invoices/Invoices'))
const CreateInvoice = lazy(() => import('./pages/Invoices/CreateInvoice'))
const Payments = lazy(() => import('./pages/Payments/Payments'))
const ProductsPage = lazy(() => import('./pages/ProductsPage'))
const InvoicePreviewPage = lazy(() => import('./pages/InvoicePreviewPage'))
const CustomerLedgerPage = lazy(() => import('./pages/CustomerLedgerPage'))
const BusinessProfilePage = lazy(() => import('./pages/BusinessProfilePage'))
import './styles/global.css'

function PageFallback() {
  return (
    <div className="page" style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--text-secondary)' }}>
      Loading page...
    </div>
  )
}

/**
 * Wraps each page with an ErrorBoundary keyed to the current route.
 * When a page crashes its content area shows the fallback; the navbar
 * stays visible. Navigating to another route clears the error.
 */
function RouteGuard({ children }) {
  const location = useLocation();
  return (
    <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<PageFallback />}>
        {children}
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Protects authenticated workspace routes while keeping /, /auth, and /pay public.
 * Allows either a signed-in Supabase user or explicit Demo Workspace access.
 */
function ProtectedRoute({ children }) {
  const { authLoading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return <PageFallback />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  return children;
}

function App() {
  const dispatch = useDispatch()
  const { customers, businessProfile, setBusinessProfile } = useApp()

  const handleAddCustomer = (data) => dispatch(addCustomer(data))
  const handleUpdateCustomer = (id, data) => {
    const existing = customers.find((c) => String(c.id) === String(id))
    dispatch(updateCustomer({ id: existing ? existing.id : id, data }))
  }
  const handleDeleteCustomer = (id) => dispatch(deleteCustomer(id))

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RouteGuard><LandingPage /></RouteGuard>} />
        <Route path="/auth" element={<RouteGuard><AuthPage /></RouteGuard>} />
        <Route path="/pay" element={<RouteGuard><PayLinkPage /></RouteGuard>} />
        <Route
          element={
            <ProtectedRoute>
              <PageLayout profile={businessProfile} />
            </ProtectedRoute>
          }
        >
          <Route
            path="dashboard"
            element={<RouteGuard><DashboardPage profile={businessProfile} /></RouteGuard>}
          />
          <Route
            path="invoices"
            element={<RouteGuard><Invoices /></RouteGuard>}
          />
          <Route
            path="invoices/new"
            element={<RouteGuard><CreateInvoice customers={customers} onAddCustomer={handleAddCustomer} /></RouteGuard>}
          />
          <Route
            path="invoices/edit/:id"
            element={<RouteGuard><CreateInvoice customers={customers} onAddCustomer={handleAddCustomer} /></RouteGuard>}
          />
          <Route
            path="customers"
            element={
              <RouteGuard>
                <CustomersPage
                  customers={customers}
                  onAdd={handleAddCustomer}
                  onUpdate={handleUpdateCustomer}
                  onDelete={handleDeleteCustomer}
                />
              </RouteGuard>
            }
          />
          <Route
            path="customers/:id"
            element={
              <RouteGuard>
                <CustomerDetailsPage
                  customers={customers}
                  onUpdate={handleUpdateCustomer}
                  onDelete={handleDeleteCustomer}
                />
              </RouteGuard>
            }
          />
          <Route
            path="customers/:id/ledger"
            element={<RouteGuard><CustomerLedgerPage customers={customers} /></RouteGuard>}
          />
          <Route
            path="payments"
            element={<RouteGuard><Payments /></RouteGuard>}
          />
          <Route
            path="products"
            element={<RouteGuard><ProductsPage /></RouteGuard>}
          />
          <Route
            path="reports"
            element={
              <RouteGuard>
                <ReportsPage />
              </RouteGuard>
            }
          />
          <Route
            path="business-profile"
            element={<RouteGuard><BusinessProfilePage profile={businessProfile} onSave={setBusinessProfile} /></RouteGuard>}
          />
          <Route path="invoice-preview" element={<RouteGuard><InvoicePreviewPage /></RouteGuard>} />
          <Route path="invoice-preview/:id" element={<RouteGuard><InvoicePreviewPage /></RouteGuard>} />
          {/* Catch-all: unknown paths inside the layout keep the navbar visible */}
          <Route path="*" element={<RouteGuard><NotFoundPage /></RouteGuard>} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
