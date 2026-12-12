import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import ErrorState from '../common/ErrorState'
import { useApp } from '../../context/AppContext'
import './PageLayout.css'

const TITLES = [
  { match: '/dashboard', title: 'Dashboard' },
  { match: '/invoices', title: 'Invoices' },
  { match: '/customers', title: 'Customers' },
  { match: '/payments', title: 'Payments' },
  { match: '/products', title: 'Products' },
  { match: '/reports', title: 'Reports & Analytics' },
  { match: '/business-profile', title: 'Business Profile' },
  { match: '/invoice-preview', title: 'Invoice Preview' },
]

function getTitle(pathname) {
  const found = TITLES.find((entry) => pathname.startsWith(entry.match))
  return found ? found.title : 'BillVault'
}

function PageLayout({ profile }) {
  const location = useLocation()
  const { workspaceLoading, workspaceError, refreshWorkspace } = useApp()

  return (
    <div className="app-shell">
      <div className="app-shell-main">
        <Navbar title={getTitle(location.pathname)} profile={profile} />
        <main className="app-shell-content">
          {workspaceLoading ? (
            <div
              className="page"
              style={{ textAlign: 'center', padding: '56px 24px', color: 'var(--text-secondary)' }}
              role="status"
            >
              Syncing your cloud workspace...
            </div>
          ) : workspaceError ? (
            <div className="page">
              <ErrorState
                title="Could not sync cloud workspace"
                message={workspaceError}
                primaryLabel="Retry Sync"
                onPrimary={refreshWorkspace}
              />
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  )
}

export default PageLayout
