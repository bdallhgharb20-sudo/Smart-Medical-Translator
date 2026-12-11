import { useEffect, useState } from 'react';

export function checkBrowserAndNativeOnline(): boolean {
  if (typeof window !== 'undefined') {
    const nativeBridge = (window as unknown as { AndroidNative?: { isNetworkAvailable?: () => boolean } }).AndroidNative;
    if (nativeBridge && typeof nativeBridge.isNetworkAvailable === 'function') {
      try {
        return Boolean(nativeBridge.isNetworkAvailable());
      } catch {
        // fallback to navigator.onLine
      }
    }
  }
  if (typeof navigator !== 'undefined') {
    return navigator.onLine !== false;
  }
  return true;
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() => checkBrowserAndNativeOnline());

  useEffect(() => {
    const handleOnline = () => setIsOnline(checkBrowserAndNativeOnline());
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const timer = window.setInterval(() => {
      const next = checkBrowserAndNativeOnline();
      setIsOnline((prev) => (prev === next ? prev : next));
    }, 5000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(timer);
    };
  }, []);

  return isOnline;
}
