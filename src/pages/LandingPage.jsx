import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ReceiptText,
  Banknote,
  QrCode,
  TrendingUp,
  Users,
  Package,
  FileEdit,
  Wallet,
} from 'lucide-react'
import billvaultLogo from '../assets/billvault_logo.jpg'
import vaultHeroImg from '../assets/vault_hero_object.jpg'
import upiWorkflowImg from '../assets/upi_invoice_workflow.jpg'
import './LandingPage.css'

const FEATURES = [
  {
    id: 'smart-invoicing',
    icon: ReceiptText,
    tone: 'gold',
    title: 'Smart Invoicing',
    description:
      'Generate detailed invoices with auto-incrementing IDs, line items, GST taxes, discounts, and clean print previews.',
  },
  {
    id: 'payment-tracking',
    icon: Banknote,
    tone: 'success',
    title: 'Payment Tracking',
    description:
      'Record partial or full settlements and see Paid, Pending, and Overdue statuses update automatically across your ledger.',
  },
  {
    id: 'upi-payments',
    icon: QrCode,
    tone: 'gold',
    title: 'UPI Payments',
    description:
      'Collect faster with built-in UPI QR codes on invoices and track settlements by UPI, Cash, or Card.',
  },
  {
    id: 'cash-flow-insights',
    icon: TrendingUp,
    tone: 'tertiary',
    title: 'Cash Flow Insights',
    description:
      'Monitor Total Revenue, Total Billed, and upcoming 7-day due alerts from a single real-time dashboard.',
  },
  {
    id: 'customer-management',
    icon: Users,
    tone: 'neutral',
    title: 'Customer Management',
    description:
      'Organize client profiles, GSTIN records, and complete per-customer billing and payment ledgers.',
  },
  {
    id: 'business-workspace',
    icon: Package,
    tone: 'neutral',
    title: 'Business Workspace',
    description:
      'Keep your product catalog, HSN codes, and business profile organized locally with zero backend setup.',
  },
]

const WORKFLOW_ITEMS = [
  {
    id: 'create',
    icon: FileEdit,
    tone: 'gold',
    title: 'Create & Customize Invoices',
    description:
      'Pick a customer, add HSN-tagged items, apply GST or discounts, and preview instantly.',
  },
  {
    id: 'collect',
    icon: QrCode,
    tone: 'success',
    title: 'Collect via UPI, Card, or Cash',
    description:
      'Embed UPI QR codes on invoices and log partial or full settlements in seconds.',
  },
  {
    id: 'track',
    icon: Wallet,
    tone: 'tertiary',
    title: 'Track Every Rupee in Real Time',
    description:
      'Watch your dashboard totals, customer ledgers, and 7-day due alerts update automatically.',
  },
]

function LandingPage() {
  const navigate = useNavigate()

  return (
    <div className="landing-shell" id="top">
      {/* Minimal Navbar: Brand only on left */}
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <a href="#top" className="landing-brand">
            <img
              src={billvaultLogo}
              alt=""
              aria-hidden="true"
              className="landing-brand-mark"
            />
            <span className="landing-brand-name">BillVault</span>
          </a>
        </div>
      </header>

      <main className="landing-main">
        {/* Hero Section: Split Editorial + 3D Vault Object */}
        <section className="landing-hero">
          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy animate-fade-up">
              <div className="landing-eyebrow">
                <span className="landing-eyebrow-dot" aria-hidden="true" />
                <span>Smart Invoicing &amp; Cash-Flow Workspace</span>
              </div>

              <h1 className="landing-hero-title">
                Every Bill. Every Payment. One Smart Vault.
              </h1>

              <p className="landing-hero-subtitle">
                Manage invoices, track payments, monitor your business cash flow,
                and keep your billing organized — all from one simple, powerful
                workspace.
              </p>

              {/* The ONLY button on the entire landing page */}
              <div className="landing-hero-cta">
                <button
                  type="button"
                  className="landing-primary-btn"
                  onClick={() => navigate('/auth')}
                >
                  <span>Get Started</span>
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="landing-hero-visual">
              <img
                src={vaultHeroImg}
                alt="Studio photograph of the matte black and brushed brass BillVault financial safe with floating glass ledger plates"
                className="landing-hero-img"
              />
            </div>
          </div>
        </section>

        {/* Key Features Section */}
        <section id="features" className="landing-features-section">
          <div className="landing-container">
            <div className="landing-section-head">
              <h2 className="landing-section-title">
                Built for Everyday Business Billing
              </h2>
              <p className="landing-section-desc">
                Every tool inside BillVault is focused on getting invoices out
                faster and tracking every rupee back in.
              </p>
            </div>

            <div className="landing-features-grid">
              {FEATURES.map((feat) => {
                const Icon = feat.icon
                return (
                  <article key={feat.id} className="landing-feature-card">
                    <div
                      className={`landing-icon-box icon-tone-${feat.tone}`}
                      aria-hidden="true"
                    >
                      <Icon size={20} />
                    </div>
                    <h3>{feat.title}</h3>
                    <p>{feat.description}</p>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* Visual Workflow Showcase */}
        <section id="workflow" className="landing-workflow-section">
          <div className="landing-container">
            <div className="landing-workflow-grid">
              <div className="landing-workflow-media">
                <div className="landing-workflow-frame">
                  <img
                    src={upiWorkflowImg}
                    alt="3D composition of a smartphone displaying a UPI QR payment code beside organized digital invoices and rising revenue bars"
                    className="landing-workflow-img"
                  />
                </div>
              </div>

              <div className="landing-workflow-content">
                <div className="landing-workflow-head">
                  <h2 className="landing-section-title">
                    From Invoice Creation to Instant UPI Settlement
                  </h2>
                  <p className="landing-section-desc">
                    Every step of your billing cycle stays connected in one
                    local-first workspace.
                  </p>
                </div>

                <div className="landing-workflow-steps">
                  {WORKFLOW_ITEMS.map((step) => {
                    const Icon = step.icon
                    return (
                      <div key={step.id} className="landing-workflow-step-card">
                        <div
                          className={`landing-icon-box icon-tone-${step.tone}`}
                          aria-hidden="true"
                        >
                          <Icon size={20} />
                        </div>
                        <div className="landing-workflow-step-body">
                          <h3>{step.title}</h3>
                          <p>{step.description}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="landing-footer">
        <div className="landing-container">
          <div className="landing-footer-inner">
            <div className="landing-footer-brand">
              <img
                src={billvaultLogo}
                alt=""
                aria-hidden="true"
                className="landing-brand-mark landing-brand-mark-sm"
              />
              <span>BillVault</span>
            </div>
            <p className="landing-footer-note">
              Simple, local-first business billing and cash-flow management.
            </p>
          </div>
          <p className="landing-footer-copyright">
            &copy; {new Date().getFullYear()} BillVault. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  )
}

export default LandingPage
