import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { AccessDeniedView } from './components/AccessDeniedView';
import { CursorGlow } from './components/CursorGlow';
import { HeroSection } from './components/HeroSection';
import { Navbar, type AppRoute } from './components/Navbar';
import { AuthProvider, useAuth } from './home/contexts/AuthContext';
import { ThemeProvider } from './home/contexts/ThemeContext';
import { ViewportProvider, useViewport } from './home/contexts/ViewportContext';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const HowItWorksPage = lazy(() =>
  import('./pages/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage }))
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const AdminLoginPage = lazy(() =>
  import('./pages/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

const PageLoader = () => (
  <div className="flex min-h-screen items-center justify-center bg-[#F4F8FF] dark:bg-[#0B1426] text-[#172B4D] dark:text-white">
    <Loader2 className="h-7 w-7 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
  </div>
);

function normalizeRoute(pathname: string): AppRoute {
  if (pathname === '/how-it-works') return '/how-it-works';
  if (pathname === '/login') return '/login';
  if (pathname === '/home') return '/home';
  if (pathname === '/admin' || pathname === '/admin/login') return '/admin/login';
  if (pathname === '/admin/dashboard') return '/admin/dashboard';
  return '/';
}

function AppRouter() {
  const { user, loading } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() =>
    normalizeRoute(window.location.pathname)
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const normalized = normalizeRoute(next);
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setRoute(normalized);
  }, []);

  // Route protection & authenticated redirect
  useEffect(() => {
    if (loading) return;
    if (route === '/home' && !user) {
      navigate('/login');
    } else if (route === '/login' && user) {
      navigate(user.role === 'ADMIN' ? '/admin/dashboard' : '/home');
    } else if (route === '/admin/dashboard' && !user) {
      navigate('/admin/login');
    } else if (route === '/admin/login' && user?.role === 'ADMIN') {
      navigate('/admin/dashboard');
    }
  }, [loading, route, user, navigate]);

  if (route === '/home') {
    if (loading || !user) {
      return <PageLoader />;
    }
    return (
      <Suspense fallback={<PageLoader />}>
        <HomePage onNavigate={navigate} />
      </Suspense>
    );
  }

  if (route === '/admin/dashboard') {
    if (loading || !user) {
      return <PageLoader />;
    }
    if (user.role !== 'ADMIN') {
      return <AccessDeniedView requiredRole="ADMIN" onNavigate={navigate} />;
    }
    return (
      <Suspense fallback={<PageLoader />}>
        <AdminDashboardPage onNavigate={navigate} />
      </Suspense>
    );
  }

  const isAuthCheckPending =
    loading && (route === '/login' || route === '/admin/login');

  return (
    <div className="min-h-screen w-full bg-[#F4F8FF] dark:bg-[#000000] text-[#172B4D] dark:text-white transition-colors duration-300">
      <CursorGlow />
      <Navbar onNavigate={navigate} />

      <main>
        {isAuthCheckPending ? (
          <div className="flex min-h-screen items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
          </div>
        ) : (
          <Suspense fallback={<PageLoader />}>
            <AnimatePresence mode="wait">
              <motion.div
                key={route}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                {route === '/' && <HeroSection onNavigate={navigate} />}
                {route === '/how-it-works' && <HowItWorksPage onNavigate={navigate} />}
                {route === '/login' && <LoginPage onNavigate={navigate} />}
                {route === '/admin/login' && <AdminLoginPage onNavigate={navigate} />}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        )}
      </main>
    </div>
  );
}

function AppShell() {
  const { isMobilePreview } = useViewport();

  if (!isMobilePreview) {
    return <AppRouter />;
  }

  return (
    <div className="min-h-dvh w-full bg-[#DCEBFF]/60 dark:bg-[#050A14] flex items-center justify-center sm:p-4">
      <div className="w-full sm:w-[412px] sm:max-w-[412px] h-dvh sm:h-[min(860px,calc(100dvh-2rem))] overflow-hidden bg-[#F4F8FF] dark:bg-[#0B1426] sm:rounded-[32px] sm:shadow-[0_24px_64px_-16px_rgba(10,26,68,0.38)] sm:border sm:border-[#DCEBFF] dark:sm:border-[#1E355E] relative flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
          <AppRouter />
        </div>
      </div>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ViewportProvider>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </ViewportProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

export default App;
