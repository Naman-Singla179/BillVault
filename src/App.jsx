import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useApp } from './context/AppContext'
import PageLayout from './components/layout/PageLayout'
import './styles/global.css'

const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const CustomersPage = lazy(() => import('./pages/CustomersPage'))
const CustomerDetailsPage = lazy(() => import('./pages/CustomerDetailsPage'))
const CustomerLedgerPage = lazy(() => import('./pages/CustomerLedgerPage'))
const ProductsPage = lazy(() => import('./pages/ProductsPage'))
const BusinessProfilePage = lazy(() => import('./pages/BusinessProfilePage'))
const InvoicePreviewPage = lazy(() => import('./pages/InvoicePreviewPage'))
const Invoices = lazy(() => import('./pages/Invoices/Invoices'))
const CreateInvoice = lazy(() => import('./pages/Invoices/CreateInvoice'))
const Payments = lazy(() => import('./pages/Payments/Payments'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))

function PageFallback() {
  return (
    <div className="page" style={{ textAlign: 'center', padding: '48px 24px', color: 'rgb(154, 161, 175)' }}>
      Loading page...
    </div>
  )
}

function App() {
  const { customers, businessProfile, addCustomer, updateCustomer, deleteCustomer, setBusinessProfile } = useApp()

  return (
    <BrowserRouter>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route element={<PageLayout profile={businessProfile} />}>
            <Route
              path="dashboard"
              element={<DashboardPage profile={businessProfile} />}
            />
            <Route
              path="invoices"
              element={<Invoices />}
            />
            <Route
              path="invoices/new"
              element={<CreateInvoice customers={customers} onAddCustomer={addCustomer} />}
            />
            <Route
              path="invoices/edit/:id"
              element={<CreateInvoice customers={customers} onAddCustomer={addCustomer} />}
            />
            <Route
              path="customers"
              element={
                <CustomersPage
                  customers={customers}
                  onAdd={addCustomer}
                  onUpdate={updateCustomer}
                  onDelete={deleteCustomer}
                />
              }
            />
            <Route
              path="customers/:id"
              element={
                <CustomerDetailsPage
                  customers={customers}
                  onUpdate={updateCustomer}
                  onDelete={deleteCustomer}
                />
              }
            />
            <Route
              path="customers/:id/ledger"
              element={<CustomerLedgerPage customers={customers} />}
            />
            <Route
              path="payments"
              element={<Payments />}
            />
            <Route
              path="products"
              element={<ProductsPage />}
            />
            <Route
              path="reports"
              element={<ReportsPage />}
            />
            <Route
              path="business-profile"
              element={<BusinessProfilePage profile={businessProfile} onSave={setBusinessProfile} />}
            />
            <Route path="invoice-preview" element={<InvoicePreviewPage />} />
            <Route path="invoice-preview/:id" element={<InvoicePreviewPage />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}

export default App
