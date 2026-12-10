import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { AppProvider } from '../context/AppContext';
import InvoicePreview from '../components/invoices/InvoicePreview';
import InvoicePreviewPage from '../pages/InvoicePreviewPage';
import { KEYS } from '../services/storage';

const mockBusiness = {
  name: 'BuildCraft Infra Pvt. Ltd.',
  address: 'Plot 45-B, Chandigarh',
  phone: '9876543210',
  email: 'accounts@buildcraftinfra.com',
  gstin: '04AABCB5678F1Z2',
  upiId: 'buildcraft@okaxis',
};

const mockCustomer = {
  id: 101,
  name: 'Skyline Heights Developers',
  address: 'VIP Road, Zirakpur',
  phone: '9814123456',
  email: 'projects@skylineheights.in',
};

const mockItems = [
  { id: 1, name: 'Fe-550D TMT Steel Rebars', quantity: 2, price: 62000, hsnSac: '7214', gst: 18 },
  { id: 2, name: 'PPC Cement Bag', quantity: 200, price: 380, hsnSac: '2523', gst: 28 },
];

const mockInvoice = {
  id: 'INV-0001',
  customerId: 101,
  date: '2026-09-05',
  dueDate: '2099-09-20',
  items: mockItems,
  subtotal: 200000,
  tax: 18,
  discount: 5000,
  total: 231000,
  status: 'PENDING',
};

describe('Multiple Invoice Templates & Print Preview', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(KEYS.business, JSON.stringify(mockBusiness));
    localStorage.setItem(KEYS.customers, JSON.stringify([mockCustomer]));
    localStorage.setItem(KEYS.invoices, JSON.stringify([mockInvoice]));
    localStorage.setItem(KEYS.payments, JSON.stringify([]));
  });

  test('renders business profile, customer info, GST, discount, and items in InvoicePreview', () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <AppProvider>
            <InvoicePreview
              business={mockBusiness}
              customer={mockCustomer}
              invoice={mockInvoice}
              items={mockItems}
              template="modern"
            />
          </AppProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByTestId('invoice-template-modern')).toBeInTheDocument();
    expect(screen.getAllByText('BuildCraft Infra Pvt. Ltd.').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/04AABCB5678F1Z2/)).toBeInTheDocument();
    expect(screen.getByText('Skyline Heights Developers')).toBeInTheDocument();
    expect(screen.getByText('Fe-550D TMT Steel Rebars')).toBeInTheDocument();
    expect(screen.getByText('18% (₹36,000)')).toBeInTheDocument();
    expect(screen.getByText('−₹5,000')).toBeInTheDocument();
    expect(screen.getByText('₹2,31,000')).toBeInTheDocument();
  });

  test('switches between Classic Formal, Modern Executive, and Compact GST Tax templates and triggers print', async () => {
    const user = userEvent.setup();
    const printSpy = jest.spyOn(window, 'print').mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={['/invoice-preview/INV-0001']}>
        <ToastProvider>
          <AppProvider>
            <Routes>
              <Route path="/invoice-preview/:id" element={<InvoicePreviewPage />} />
            </Routes>
          </AppProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByTestId('invoice-template-modern')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Classic Formal/i }));
    expect(screen.getByTestId('invoice-template-classic')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Compact GST Tax/i }));
    expect(screen.getByTestId('invoice-template-gst')).toBeInTheDocument();
    expect(screen.getByText(/CGST \(9%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/SGST \(9%\)/i)).toBeInTheDocument();
    expect(screen.getByText('7214')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Print \/ Save as PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    printSpy.mockRestore();
  });
});
