import React, { createContext, useContext, useEffect, useState } from 'react';

interface ViewportContextValue {
  isMobilePreview: boolean;
  isSmallScreen: boolean;
  isMobileMode: boolean;
  setMobilePreview: (enabled: boolean) => void;
  toggleMobilePreview: () => void;
}

const ViewportContext = createContext<ViewportContextValue | undefined>(undefined);

export const ViewportProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isMobilePreview, setIsMobilePreview] = useState(false);
  const [isSmallScreen, setIsSmallScreen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsSmallScreen(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isMobilePreview) {
      document.documentElement.setAttribute('data-mobile-preview', 'true');
    } else {
      document.documentElement.removeAttribute('data-mobile-preview');
    }
    return () => {
      document.documentElement.removeAttribute('data-mobile-preview');
    };
  }, [isMobilePreview]);

  const toggleMobilePreview = () => setIsMobilePreview((v) => !v);

  return (
    <ViewportContext.Provider
      value={{
        isMobilePreview,
        isSmallScreen,
        isMobileMode: isMobilePreview || isSmallScreen,
        setMobilePreview: setIsMobilePreview,
        toggleMobilePreview,
      }}
    >
      {children}
    </ViewportContext.Provider>
  );
};

export function useViewport(): ViewportContextValue {
  const ctx = useContext(ViewportContext);
  if (!ctx) {
    throw new Error('useViewport must be used inside ViewportProvider');
  }
  return ctx;
}
