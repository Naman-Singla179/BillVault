import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { useDispatch } from 'react-redux'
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
import CustomerLedgerPage from './pages/CustomerLedgerPage'
import ProductsPage from './pages/ProductsPage'

import BusinessProfilePage from './pages/BusinessProfilePage'
import InvoicePreviewPage from './pages/InvoicePreviewPage'
import Invoices from './pages/Invoices/Invoices'
import CreateInvoice from './pages/Invoices/CreateInvoice'
import Payments from './pages/Payments/Payments'
import './styles/global.css'

// Lazy-load the heavy Recharts analytics bundle so initial routes stay lightweight
const ReportsPage = lazy(() => import('./pages/ReportsPage'))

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
      {children}
    </ErrorBoundary>
  );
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
        <Route element={<PageLayout profile={businessProfile} />}>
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
                <Suspense fallback={<PageFallback />}>
                  <ReportsPage />
                </Suspense>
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
