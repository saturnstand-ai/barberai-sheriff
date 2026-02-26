import { useEffect, useState, Suspense, lazy } from 'react';
import { Toaster } from 'react-hot-toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LiteModeProvider, useLiteMode } from './hooks/useLiteMode';
import { OpenInTelegramScreen } from './components/OpenInTelegramScreen';
import { SubscribeScreen } from './components/SubscribeScreen';
import { AnimatedBackground } from './components/ui/animated-background';

const MainAppPage = lazy(() => import('./pages/MainAppPage').then(m => ({ default: m.MainAppPage })));

const QuickLoader = () => (
  <div className="loading-overlay">
    <div className="quick-spinner" />
  </div>
);

type AccessState = 'loading' | 'need_bot' | 'need_subscription' | 'allowed';

function AppContent() {
  const { isLiteMode, isMobile } = useLiteMode();
  const [accessState, setAccessState] = useState<AccessState>('loading');

  useEffect(() => {
    const checkAccess = async () => {
      if (typeof window === 'undefined') {
        setAccessState('loading');
        return;
      }

      const initData = window.Telegram?.WebApp?.initData;
      
      if (!initData) {
        setAccessState('need_bot');
        return;
      }

      try {
        const response = await fetch('/api/me', {
          headers: {
            'X-Telegram-InitData': initData,
          },
        });

        if (response.ok) {
          setAccessState('allowed');
        } else if (response.status === 403) {
          setAccessState('need_subscription');
        } else {
          setAccessState('need_bot');
        }
      } catch (error) {
        console.error('Access check failed:', error);
        setAccessState('need_bot');
      }
    };

    checkAccess();
  }, []);

  useEffect(() => {
    if (isLiteMode) {
      document.body.classList.add('lite-mode');
    } else {
      document.body.classList.remove('lite-mode');
    }
    return () => {
      document.body.classList.remove('lite-mode');
    };
  }, [isLiteMode]);

  if (accessState === 'loading') {
    return <QuickLoader />;
  }

  if (accessState === 'need_bot') {
    return <OpenInTelegramScreen />;
  }

  if (accessState === 'need_subscription') {
    return <SubscribeScreen />;
  }

  const particleCount = isLiteMode ? 0 : (isMobile ? 12 : 30);

  return (
    <div className="relative min-h-dvh bg-sheriff-bg flex flex-col">
      {!isLiteMode && (
        <div className="fixed inset-0 z-0 pointer-events-none" style={{ touchAction: 'none' }}>
          <AnimatedBackground 
            color="#d4af37" 
            particleCount={particleCount}
            className="opacity-50"
          />
        </div>
      )}

      <div className="relative z-10 flex-1 flex flex-col min-h-0">
        <Suspense fallback={<QuickLoader />}>
          <MainAppPage />
        </Suspense>
      </div>
      
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 3000,
          style: {
            background: 'rgba(20, 20, 22, 0.85)',
            color: 'rgba(255, 255, 255, 0.95)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '16px',
            padding: '14px 18px',
            fontSize: '15px',
            fontWeight: '500',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 8px 24px rgba(0, 0, 0, 0.5)',
            maxWidth: '90vw',
          },
          success: {
            iconTheme: {
              primary: '#D4AF37',
              secondary: 'rgba(20, 20, 22, 0.95)',
            },
            style: {
              border: '1px solid rgba(212, 175, 55, 0.15)',
            },
          },
          error: {
            iconTheme: {
              primary: '#FF6B6B',
              secondary: 'rgba(20, 20, 22, 0.95)',
            },
            style: {
              border: '1px solid rgba(255, 107, 107, 0.15)',
            },
          },
        }}
      />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <LiteModeProvider>
        <AppContent />
      </LiteModeProvider>
    </ErrorBoundary>
  );
}

export default App;

