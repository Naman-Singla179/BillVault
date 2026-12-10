import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useToast } from '../context/ToastContext'
import './AuthPage.css'

function AuthPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { businessProfile, setBusinessProfile } = useApp()

  const [mode, setMode] = useState('signin')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})

  const [form, setForm] = useState({
    businessName: '',
    email: businessProfile?.email || '',
    password: '',
    confirmPassword: '',
  })

  function handleModeChange(nextMode) {
    setMode(nextMode)
    setErrors({})
  }

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  function validate() {
    const nextErrors = {}
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (mode === 'signup' && !form.businessName.trim()) {
      nextErrors.businessName = 'Business name is required'
    }

    if (!form.email.trim()) {
      nextErrors.email = 'Email address is required'
    } else if (!emailRegex.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email address'
    }

    if (!form.password) {
      nextErrors.password = 'Password is required'
    } else if (form.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters'
    }

    if (mode === 'signup' && form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = 'Passwords do not match'
    }

    return nextErrors
  }

  function handleSubmit(e) {
    e.preventDefault()
    const nextErrors = validate()
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    if (mode === 'signup') {
      setBusinessProfile({
        ...(businessProfile || {}),
        name: form.businessName.trim(),
        email: form.email.trim(),
      })
      toast.success('Workspace created! Welcome to BillVault.')
    } else {
      toast.success('Signed in to BillVault workspace.')
    }

    navigate('/dashboard')
  }

  function handleDemoAccess() {
    toast.success('Entered BillVault demo workspace.')
    navigate('/dashboard')
  }

  return (
    <div className="auth-shell">
      <header className="auth-header">
        <div className="auth-header-inner">
          <Link to="/" className="auth-back-link">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Home</span>
          </Link>

          <Link to="/" className="auth-brand" aria-label="BillVault Home">
            <span className="auth-brand-mark" aria-hidden="true">
              BV
            </span>
            <span className="auth-brand-name">BillVault</span>
          </Link>
        </div>
      </header>

      <main className="auth-main">
        <div className="auth-card card">
          <div className="auth-card-head">
            <div className="auth-lock-badge" aria-hidden="true">
              <Lock size={18} />
            </div>
            <h1>
              {mode === 'signin' ? 'Sign in to BillVault' : 'Create your BillVault'}
            </h1>
            <p>
              {mode === 'signin'
                ? 'Access your invoices, customer ledgers, and payment tracking.'
                : 'Set up your smart invoicing & cash-flow workspace in seconds.'}
            </p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`auth-tab ${mode === 'signin' ? 'active' : ''}`}
              onClick={() => handleModeChange('signin')}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => handleModeChange('signup')}
            >
              Create Account
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {mode === 'signup' && (
              <div className="form-field">
                <label htmlFor="auth-business-name">
                  Business Name <span className="required">*</span>
                </label>
                <input
                  id="auth-business-name"
                  type="text"
                  aria-required="true"
                  aria-invalid={errors.businessName ? 'true' : 'false'}
                  aria-describedby={errors.businessName ? 'auth-business-error' : undefined}
                  value={form.businessName}
                  onChange={(e) => handleChange('businessName', e.target.value)}
                  placeholder="e.g. BuildCraft Infra & Construction"
                />
                {errors.businessName && (
                  <span id="auth-business-error" className="field-error" role="alert">
                    {errors.businessName}
                  </span>
                )}
              </div>
            )}

            <div className="form-field">
              <label htmlFor="auth-email">
                Email Address <span className="required">*</span>
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                aria-required="true"
                aria-invalid={errors.email ? 'true' : 'false'}
                aria-describedby={errors.email ? 'auth-email-error' : undefined}
                value={form.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="you@company.com"
              />
              {errors.email && (
                <span id="auth-email-error" className="field-error" role="alert">
                  {errors.email}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="auth-password">
                Password <span className="required">*</span>
              </label>
              <div className="auth-password-wrap">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  aria-required="true"
                  aria-invalid={errors.password ? 'true' : 'false'}
                  aria-describedby={errors.password ? 'auth-password-error' : undefined}
                  value={form.password}
                  onChange={(e) => handleChange('password', e.target.value)}
                  placeholder="Enter at least 6 characters"
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
              {errors.password && (
                <span id="auth-password-error" className="field-error" role="alert">
                  {errors.password}
                </span>
              )}
            </div>

            {mode === 'signup' && (
              <div className="form-field">
                <label htmlFor="auth-confirm-password">
                  Confirm Password <span className="required">*</span>
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-required="true"
                  aria-invalid={errors.confirmPassword ? 'true' : 'false'}
                  aria-describedby={errors.confirmPassword ? 'auth-confirm-error' : undefined}
                  value={form.confirmPassword}
                  onChange={(e) => handleChange('confirmPassword', e.target.value)}
                  placeholder="Re-enter your password"
                />
                {errors.confirmPassword && (
                  <span id="auth-confirm-error" className="field-error" role="alert">
                    {errors.confirmPassword}
                  </span>
                )}
              </div>
            )}

            <button type="submit" className="btn btn-primary auth-submit-btn">
              <span>{mode === 'signin' ? 'Sign In to Workspace' : 'Create Workspace'}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button
            type="button"
            className="btn btn-secondary auth-demo-btn"
            onClick={handleDemoAccess}
          >
            Continue with Demo Workspace
          </button>
        </div>
      </main>
    </div>
  )
}

export default AuthPage
