const DEFAULT_ANDROID_CLOUD_BASE =
  'https://ais-pre-bsoxagyvmghkvdlaoadhu6-935023999576.europe-west2.run.app';

/**
 * Resolves relative `/api/*` paths so the web app works seamlessly both
 * on the hosted web server AND when bundled offline inside Android WebView
 * (`https://appassets.androidplatform.net`).
 */
export function resolveApiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  if (typeof window === 'undefined') return path;

  const injectedBase = (window as unknown as { __ANDROID_API_BASE__?: string }).__ANDROID_API_BASE__;
  if (typeof injectedBase === 'string' && /^https?:\/\//i.test(injectedBase)) {
    return `${injectedBase.replace(/\/+$/, '')}${path}`;
  }

  if (window.location.hostname === 'appassets.androidplatform.net') {
    const envBase = (import.meta as unknown as { env?: Record<string, string> })?.env?.VITE_CLOUD_API_BASE;
    const base =
      typeof envBase === 'string' && /^https?:\/\//i.test(envBase)
        ? envBase.replace(/\/+$/, '')
        : DEFAULT_ANDROID_CLOUD_BASE;
    return `${base}${path}`;
  }

  return path;
}
