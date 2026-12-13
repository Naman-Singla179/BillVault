import { Route, Routes } from 'react-router-dom';
import { screen, within } from '@testing-library/react';
import LandingPage from '../pages/LandingPage';
import { renderWithProviders, userEvent } from './testUtils';

describe('LandingPage workflow showcase and footer', () => {
  test('renders the workflow section and all 3 workflow step cards with wrapped body containers', () => {
    const { container } = renderWithProviders(<LandingPage />, { route: '/' });

    expect(
      screen.getByRole('heading', { name: 'From Invoice Creation to Instant UPI Settlement' })
    ).toBeInTheDocument();

    const stepCards = container.querySelectorAll('.landing-workflow-step-card');
    expect(stepCards).toHaveLength(3);

    stepCards.forEach((card) => {
      expect(card.querySelector('.landing-workflow-step-body')).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { name: 'Create & Customize Invoices' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Collect via UPI, Card, or Cash' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Track Every Rupee in Real Time' })).toBeInTheDocument();
  });

  test('renders footer note and centered copyright text for current year', () => {
    renderWithProviders(<LandingPage />, { route: '/' });

    const footer = screen.getByRole('contentinfo');
    expect(
      within(footer).getByText('Simple, local-first business billing and cash-flow management.')
    ).toBeInTheDocument();

    const expectedYear = new Date().getFullYear();
    expect(
      within(footer).getByText(`© ${expectedYear} BillVault. All rights reserved.`)
    ).toBeInTheDocument();
  });

  test('navigates to /auth when Get Started is clicked', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/auth" element={<div>Auth Screen</div>} />
      </Routes>,
      { route: '/' }
    );

    await user.click(screen.getByRole('button', { name: /Get Started/i }));
    expect(screen.getByText('Auth Screen')).toBeInTheDocument();
  });
});
