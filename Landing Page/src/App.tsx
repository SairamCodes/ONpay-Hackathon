import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { CursorGlow } from './components/CursorGlow';
import { HeroSection } from './components/HeroSection';
import { Navbar, type AppRoute } from './components/Navbar';
import { AuthProvider, useAuth } from './home/contexts/AuthContext';
import { ThemeProvider } from './home/contexts/ThemeContext';
import { HomePage } from './pages/HomePage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { LoginPage } from './pages/LoginPage';

function normalizeRoute(pathname: string): AppRoute {
  if (pathname === '/how-it-works') return '/how-it-works';
  if (pathname === '/login') return '/login';
  if (pathname === '/home') return '/home';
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
    if (window.location.pathname !== next) {
      window.history.pushState({}, '', next);
    }
    setRoute(next);
  }, []);

  // Route protection & authenticated redirect
  useEffect(() => {
    if (loading) return;
    if (route === '/home' && !user) {
      navigate('/login');
    } else if (route === '/login' && user) {
      navigate('/home');
    }
  }, [loading, route, user, navigate]);

  const isAuthCheckPending = loading && (route === '/home' || route === '/login');

  if (route === '/home') {
    if (loading || !user) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F4F8FF] dark:bg-[#0B1426] text-[#172B4D] dark:text-white">
          <Loader2 className="h-7 w-7 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
        </div>
      );
    }
    return <HomePage onNavigate={navigate} />;
  }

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
            </motion.div>
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

export default App;
