import React, { useState, useEffect } from 'react';
import { WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { dictionaryIndexedDB, IndexedDBStats } from '../core/storage/DictionaryIndexedDB';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [stats, setStats] = useState<IndexedDBStats | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(false);

  useEffect(() => {
    dictionaryIndexedDB.getStats().then(s => setStats(s));
  }, [isOnline]);

  useEffect(() => {
    if (isOnline) {
      setDismissed(false);
    }
  }, [isOnline]);

  if (isOnline || dismissed) return null;

  return (
    <div className="fixed bottom-20 sm:bottom-6 left-3 right-3 sm:left-6 sm:right-auto z-40 max-w-md bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 p-3.5 rounded-2xl border border-amber-300 dark:border-amber-500/40 shadow-lg backdrop-blur-md animate-fadeIn">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 border border-amber-200 dark:border-amber-800/60">
            <WifiOff className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>الوضع المحلي أوفلاين</span>
              <span className="text-slate-400 font-normal" aria-hidden="true">·</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">IndexedDB جاهز</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              يعمل القاموس الطبي، البحث الفوري، والترجمة محلياً بالكامل ({stats?.termsCount || 500}+ مصطلحاً).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg transition-colors"
          title="إغلاق التنبيه"
          aria-label="إغلاق التنبيه"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
