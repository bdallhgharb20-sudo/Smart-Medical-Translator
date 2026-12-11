/**
 * Detects whether the app is running inside the bundled Android WebView APK
 * (`https://appassets.androidplatform.net`) or with AndroidNative bridge injected.
 */
export function isAndroidAppMode(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    __ANDROID_APK_MODE__?: boolean;
    AndroidNative?: unknown;
  };
  return (
    Boolean(w.__ANDROID_APK_MODE__) ||
    Boolean(w.AndroidNative) ||
    window.location.hostname === 'appassets.androidplatform.net'
  );
}

/**
 * Returns an explicitly configured cloud backend base URL (if any), or null
 * when running purely standalone / offline-first in the Android APK.
 */
export function getConfiguredCloudApiBase(): string | null {
  if (typeof window === 'undefined') return null;
  const injectedBase = (window as unknown as { __ANDROID_API_BASE__?: string }).__ANDROID_API_BASE__;
  if (typeof injectedBase === 'string' && /^https?:\/\//i.test(injectedBase.trim())) {
    return injectedBase.trim().replace(/\/+$/, '');
  }
  const envBase = (import.meta as unknown as { env?: Record<string, string> })?.env?.VITE_CLOUD_API_BASE;
  if (typeof envBase === 'string' && /^https?:\/\//i.test(envBase.trim())) {
    return envBase.trim().replace(/\/+$/, '');
  }
  return null;
}

/**
 * True only when the app is served by an active Express backend (web)
 * or explicitly configured with a live VITE_CLOUD_API_BASE.
 */
export function hasBackendServer(): boolean {
  if (typeof window === 'undefined') return false;
  if (!isAndroidAppMode()) return true;
  return Boolean(getConfiguredCloudApiBase());
}

/**
 * Resolves relative `/api/*` paths so the web app works seamlessly
 * on the hosted web server, or against an explicitly configured backend URL.
 */
export function resolveApiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  if (typeof window === 'undefined') return path;
  const configuredBase = getConfiguredCloudApiBase();
  if (configuredBase) {
    return `${configuredBase}${path}`;
  }
  return path;
}
