import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './app/AuthContext';
import { AppShell } from './components/AppShell';
import { LandingPage } from './features/landing/LandingPage';

const LoginPage = lazy(() =>
  import('./features/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const OnboardingPage = lazy(() =>
  import('./features/auth/OnboardingPage').then((m) => ({ default: m.OnboardingPage }))
);
const BrowsePage = lazy(() =>
  import('./features/listings/BrowsePage').then((m) => ({ default: m.BrowsePage }))
);
const ListingDetailPage = lazy(() =>
  import('./features/listings/ListingDetailPage').then((m) => ({ default: m.ListingDetailPage }))
);
const SellPage = lazy(() =>
  import('./features/listings/SellPage').then((m) => ({ default: m.SellPage }))
);
const InboxPage = lazy(() =>
  import('./features/messaging/InboxPage').then((m) => ({ default: m.InboxPage }))
);
const ActivityPage = lazy(() =>
  import('./features/activity/ActivityPage').then((m) => ({ default: m.ActivityPage }))
);
const ProfilePage = lazy(() =>
  import('./features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const AdminPage = lazy(() =>
  import('./features/admin/AdminPage').then((m) => ({ default: m.AdminPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function RouteFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center text-sm font-medium text-ink-secondary">
      Loading UniTrade...
    </div>
  );
}

function PublicLayout({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, onboarded, profile } = useAuth();
  if (!loading && isAuthenticated && (!onboarded || profile?.reverify_required)) {
    return <Navigate to="/onboarding" replace />;
  }
  return <AppShell>{children}</AppShell>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, onboarded, profile } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center text-sm font-medium text-ink-secondary">
        Loading UniTrade...
      </div>
    );
  }
  if (!isAuthenticated) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }
  if (!onboarded || profile?.reverify_required) {
    return <Navigate to="/onboarding" replace />;
  }
  return <AppShell>{children}</AppShell>;
}

function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, onboarded, profile } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (onboarded && !profile?.reverify_required) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  if (!profile?.is_admin) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/onboarding"
          element={
            <OnboardingGate>
              <OnboardingPage />
            </OnboardingGate>
          }
        />

        {/* Publicly browseable storefront & item views */}
        <Route
          path="/"
          element={
            <PublicLayout>
              <LandingPage />
            </PublicLayout>
          }
        />
        <Route
          path="/browse"
          element={
            <PublicLayout>
              <BrowsePage />
            </PublicLayout>
          }
        />
        <Route
          path="/search"
          element={
            <PublicLayout>
              <BrowsePage />
            </PublicLayout>
          }
        />
        <Route
          path="/category/:slug"
          element={
            <PublicLayout>
              <BrowsePage />
            </PublicLayout>
          }
        />
        <Route
          path="/listings/:id"
          element={
            <PublicLayout>
              <ListingDetailPage />
            </PublicLayout>
          }
        />

        {/* Authenticated student routes */}
        <Route
          path="/sell"
          element={
            <ProtectedRoute>
              <SellPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/listings/:id/edit"
          element={
            <ProtectedRoute>
              <SellPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/inbox"
          element={
            <ProtectedRoute>
              <InboxPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/inbox/:conversationId"
          element={
            <ProtectedRoute>
              <InboxPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/activity"
          element={
            <ProtectedRoute>
              <ActivityPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AdminPage />
              </AdminRoute>
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
