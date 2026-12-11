import React, { useState, useEffect } from 'react';
import {
  X,
  HardDrive,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Sparkles,
  Scissors,
  Activity,
  Cpu
} from 'lucide-react';
import { memoryManager, MemorySnapshot } from '../core/device/MemoryManager';

interface MemoryManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToSplitter?: () => void;
}

export const MemoryManagementModal: React.FC<MemoryManagementModalProps> = ({
  isOpen,
  onClose,
  onNavigateToSplitter
}) => {
  const [snapshot, setSnapshot] = useState<MemorySnapshot>(() => memoryManager.getMemorySnapshot());
  const [actionMessage, setActionMessage] = useState<string>('');
  const [isCleaning, setIsCleaning] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setSnapshot(memoryManager.getMemorySnapshot());

    const unsub = memoryManager.subscribe((snap) => {
      setSnapshot(snap);
    });

    const interval = setInterval(() => {
      setSnapshot(memoryManager.getMemorySnapshot());
    }, 2000);

    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePurgeAll = () => {
    setIsCleaning(true);
    setTimeout(() => {
      const res = memoryManager.purgeAllTransientMemory();
      setSnapshot(memoryManager.getMemorySnapshot());
      setActionMessage(res.statusText);
      setIsCleaning(false);
      setTimeout(() => setActionMessage(''), 4000);
    }, 200);
  };

  const handleRevokeUrls = () => {
    const count = memoryManager.revokeAllBlobUrls();
    setSnapshot(memoryManager.getMemorySnapshot());
    setActionMessage(`تم إبطال وإلغاء ${count} رابط تخزين مؤقت (Blob URL).`);
    setTimeout(() => setActionMessage(''), 3000);
  };

  const statusColor =
    snapshot.status === 'critical'
      ? 'text-rose-600 bg-rose-50 border-rose-200 dark:bg-rose-950/60 dark:border-rose-900'
      : snapshot.status === 'warning'
      ? 'text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-950/60 dark:border-amber-900'
      : 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-900';

  const statusText =
    snapshot.status === 'critical'
      ? 'ضغط مرتفع على الذاكرة'
      : snapshot.status === 'warning'
      ? 'استهلاك متوسط'
      : 'استهلاك طبيعي ومستقر';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl relative overflow-hidden animate-scaleUp">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                إدارة شؤون الذاكرة والموارد المؤقتة
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                مراقبة استهلاك RAM وحماية التطبيق من الانهيار عند ترجمة الملازم الكبيرة
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Badge & Health Indicator */}
        <div className={`p-4 rounded-2xl border mb-4 flex items-center justify-between ${statusColor}`}>
          <div className="flex items-center gap-2.5">
            {snapshot.status === 'safe' ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
            <div>
              <span className="text-xs font-bold block">{statusText}</span>
              <span className="text-[11px] opacity-90 block mt-0.5">
                {snapshot.isMemoryApiSupported
                  ? 'قياس حقيقي مباشر من متصفح الجهاز'
                  : 'تقدير الموارد المسجلة في الجلسة'}
              </span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-base font-black font-mono">
              {snapshot.pressurePercent}%
            </span>
          </div>
        </div>

        {/* Live Gauges */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-bold mb-1">
              <Activity className="w-3.5 h-3.5 text-blue-500" />
              <span>الذاكرة المستخدمة:</span>
            </div>
            <div className="text-lg font-black text-slate-900 dark:text-white font-mono">
              {snapshot.usedJSHeapMB} <span className="text-xs font-normal text-slate-400">MB</span>
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              من سقف {snapshot.jsHeapLimitMB} MB
            </span>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-bold mb-1">
              <Layers className="w-3.5 h-3.5 text-purple-500" />
              <span>عناصر الذاكرة المؤقتة:</span>
            </div>
            <div className="text-lg font-black text-slate-900 dark:text-white font-mono">
              {snapshot.trackedUrlsCount + snapshot.activeCanvasesCount}
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              {snapshot.trackedUrlsCount} روابط Blob • {snapshot.activeCanvasesCount} كانفاس
            </span>
          </div>
        </div>

        {/* Action feedback message */}
        {actionMessage && (
          <div className="mb-4 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-bold">{actionMessage}</span>
          </div>
        )}

        {/* Cleaning Action Buttons */}
        <div className="space-y-2 mb-4">
          <button
            onClick={handlePurgeAll}
            disabled={isCleaning}
            className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-blue-600/20"
          >
            <RefreshCw className={`w-4 h-4 ${isCleaning ? 'animate-spin' : ''}`} />
            <span>تفريغ شامل وتحرير كافة الموارد المؤقتة (Purge All)</span>
          </button>

          <button
            onClick={handleRevokeUrls}
            className="w-full py-2 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors border border-slate-200 dark:border-slate-700"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            <span>إلغاء روابط الملفات المؤقتة المسجلة</span>
          </button>
        </div>

        {/* Pro Tip for large files */}
        <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 rounded-2xl border border-blue-200/60 dark:border-blue-900/40 text-[11px] text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span>
              نصيحة للملازم الكبيرة (+50 صفحة): يمكنك استخدام أداة <strong>«قسّم الملزمة»</strong> لتقسيم الملف إلى فصول خفيفة دون التأثير على ذاكرة الهاتف.
            </span>
            {onNavigateToSplitter && (
              <button
                onClick={() => {
                  onClose();
                  onNavigateToSplitter();
                }}
                className="mt-1.5 text-blue-700 dark:text-blue-400 font-bold underline flex items-center gap-1 cursor-pointer"
              >
                <Scissors className="w-3 h-3" />
                <span>الانتقال لأداة تقسيم الملفات</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
