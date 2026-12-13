import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../app/AuthContext';
import { AppRoutes } from '../App';
import { resetDemoState } from '../lib/demoStore';
import { formatInr } from '../lib/format';
import { validateImageFile } from '../lib/imageCompression';

function renderAppAt(route: string) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('UniTrade Heritage Campus Marketplace', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDemoState();
    Element.prototype.scrollIntoView = () => {};
  });

  it('formats INR currency using Indian grouping', () => {
    expect(formatInr(125000)).toBe('₹1,25,000');
  });

  it('validates allowed image MIME types and 5MB cap', () => {
    const badType = new File(['abc'], 'doc.pdf', { type: 'application/pdf' });
    expect(validateImageFile(badType)).toContain('JPEG, PNG, or WebP');

    const okFile = new File(['abc'], 'photo.webp', { type: 'image/webp' });
    expect(validateImageFile(okFile)).toBeNull();
  });

  it('lets unauthenticated visitors view home landing page, browse items, inspect details, then gates buying behind login', async () => {
    renderAppAt('/');

    await waitFor(() => {
      expect(screen.getByText(/Give good gear/i)).toBeInTheDocument();
      expect(screen.getByText(/From listing to handoff/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('link', { name: /Browse listings/i }));

    await waitFor(() => {
      expect(screen.getByText(/Better campus deals\./i)).toBeInTheDocument();
      expect(screen.getByText(/Engineering Drawing Kit/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/Engineering Drawing Kit/i));

    await waitFor(() => {
      expect(screen.getByText(/Aarav Mehta/i)).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Log in to Buy & Chat Seller/i })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Log in to Buy & Chat Seller/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome back!/i)).toBeInTheDocument();
    });
  });

  it('blocks non-@heritageit.edu.in emails including other college domains', async () => {
    renderAppAt('/login');

    fireEvent.change(screen.getByLabelText(/College Email/i), {
      target: { value: 'student@hithaldia.ac.in' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send Login Code/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/@heritageit\.edu\.in/i);
    });
  });

  it('completes @heritageit.edu.in OTP login, returns to listing detail, and never exposes seller email', async () => {
    renderAppAt('/login?redirect=%2Flistings%2Flist-1');

    fireEvent.change(screen.getByLabelText(/College Email/i), {
      target: { value: 'meera@heritageit.edu.in' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send Login Code/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/One-Time Passcode/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/One-Time Passcode/i), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Enter Marketplace/i }));

    await waitFor(() => {
      expect(screen.getByText(/Aarav Mehta/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Message Aarav/i })).toBeInTheDocument();
    });

    expect(screen.queryByText(/aarav\..*@/i)).not.toBeInTheDocument();
  });

  it('searches /browse, shows empty state, opens Inbox, and shows Create Listing view', async () => {
    resetDemoState();
    const seeded = JSON.parse(localStorage.getItem('unitrade_demo_state_v2')!);
    seeded.currentUserId = 'demo-student-1';
    localStorage.setItem('unitrade_demo_state_v2', JSON.stringify(seeded));

    renderAppAt('/browse');

    await waitFor(() => {
      expect(screen.getByText(/Fresh on campus/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Search listings/i), {
      target: { value: 'nonexistent-quantum-item-xyz' },
    });

    await waitFor(() => {
      expect(screen.getByText(/No items found/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Clear filters/i }));

    await waitFor(() => {
      expect(screen.getByText(/Engineering Drawing Kit/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('link', { name: /Messages/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Messages/i })).toBeInTheDocument();
      expect(screen.getAllByText(/Aarav Mehta/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Meetup agreed/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('link', { name: /List an item/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /List an item/i })).toBeInTheDocument();
      expect(screen.getByText(/From listing to handoff/i)).toBeInTheDocument();
    });
  });

  it('allows admin user to open moderation console and inspect stats', async () => {
    resetDemoState();
    const seeded = JSON.parse(localStorage.getItem('unitrade_demo_state_v2')!);
    seeded.currentUserId = 'demo-student-1';
    localStorage.setItem('unitrade_demo_state_v2', JSON.stringify(seeded));

    renderAppAt('/admin');

    await waitFor(() => {
      expect(screen.getByText(/Campus Admin Dashboard/i)).toBeInTheDocument();
      expect(screen.getByText(/Open Reports/i)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Reports Queue/i })).toBeInTheDocument();
    });
  });

  it('supports Test Buyer dev preset on /login to message a seller without OTP', async () => {
    renderAppAt('/login?redirect=%2Flistings%2Flist-1');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Test Buyer/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Test Buyer/i }));
    expect(screen.getByLabelText(/Dev Email/i)).toHaveValue('test.buyer@heritageit.edu.in');

    fireEvent.click(screen.getByRole('button', { name: /Dev Sign In/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Message Aarav/i })).toBeInTheDocument();
    });
  });
});
