import React, { useState, useEffect } from 'react';
import { 
  X, 
  Cpu, 
  HardDrive, 
  Gauge, 
  Zap, 
  ShieldCheck, 
  AlertTriangle, 
  Sparkles,
  Layers
} from 'lucide-react';
import { DeviceProfile, DeviceTier, PerformanceMode } from '../types';
import { deviceCapabilityManager } from '../core/device/DeviceCapabilityManager';

interface DeviceTierModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DeviceTierModal: React.FC<DeviceTierModalProps> = ({ isOpen, onClose }) => {
  const [profile, setProfile] = useState<DeviceProfile>(deviceCapabilityManager.getProfile());
  const [memWarning, setMemWarning] = useState<boolean>(false);

  useEffect(() => {
    const unsub = deviceCapabilityManager.subscribe(p => setProfile(p));
    setMemWarning(deviceCapabilityManager.isMemoryConstrained());
    return unsub;
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">فاحص قدرات الجهاز والأداء (Device Manager)</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">تكييف التطبيق تلقائياً لمنع التهنيج ونفاد الذاكرة</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Real Detected Specs */}
        <div className="grid grid-cols-2 gap-3 my-4">
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1">
              <HardDrive className="w-3.5 h-3.5" />
              <span>ذاكرة RAM المقدرة</span>
            </div>
            <div className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {profile.ramGB} GB
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1">
              <Gauge className="w-3.5 h-3.5" />
              <span>أنوية المعالج (CPU)</span>
            </div>
            <div className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {profile.cpuCores} Cores
            </div>
          </div>
        </div>

        {memWarning && (
          <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>تنبيه: الذاكرة مشغولة حالياً بنسبة مرتفعة. ينصح باستخدام وضع توفير الطاقة.</span>
          </div>
        )}

        {/* Device Tier Selector */}
        <div className="mb-5">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
            فئة التشغيل الحالية:
          </label>
          <div className="space-y-2">
            {[
              {
                id: 'tier1_low' as DeviceTier,
                name: 'الفئة الأولى: الهواتف الضعيفة (2–3 GB RAM)',
                desc: 'تقسيم الصفحات إلى دفعات صغيرة (2 صفحة)، خفض دقة OCR لتوفير الذاكرة، حظر النماذج الثقيلة.'
              },
              {
                id: 'tier2_mid' as DeviceTier,
                name: 'الفئة الثانية: الهواتف المتوسطة (4–6 GB RAM)',
                desc: 'معالجة متوازنة حتى 6 صفحات بالدفعة الواحدة، OCR بدقة قياسية، تشغيل أدوات الشرح والتلخيص.'
              },
              {
                id: 'tier3_high' as DeviceTier,
                name: 'الفئة الثالثة: الهواتف القوية (8+ GB RAM)',
                desc: 'معالجة حتى 15 صفحة دفعة واحدة، أعلى دقة ممكنة للصور والمخططات، دعم النماذج المتقدمة.'
              }
            ].map(t => (
              <button
                key={t.id}
                onClick={() => deviceCapabilityManager.setTier(t.id)}
                className={`w-full text-right p-3 rounded-xl border text-xs transition-all ${
                  profile.tier === t.id
                    ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <div className="font-bold flex items-center justify-between">
                  <span>{t.name}</span>
                  {profile.tier === t.id && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-600 text-white font-semibold">محدد</span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{t.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Performance Mode */}
        <div className="mb-5">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
            نمط استهلاك الطاقة والأداء:
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'power_saver' as PerformanceMode, label: 'توفير الطاقة', icon: Zap },
              { id: 'balanced' as PerformanceMode, label: 'متوازن (موصى به)', icon: ShieldCheck },
              { id: 'high_performance' as PerformanceMode, label: 'أداء عالي', icon: Sparkles }
            ].map(m => {
              const Icon = m.icon;
              const isSelected = profile.performanceMode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => deviceCapabilityManager.setPerformanceMode(m.id)}
                  className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                    isSelected
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-1" />
                  <span className="text-[11px]">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Limits Info */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
          <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-blue-600" />
            <span>الحدود التشغيلية المفعلة الآن:</span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-400">
            <span>الحد الأقصى لمعالجة الصفحات بالدفعة:</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{profile.maxBatchPages} صفحات</span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-400">
            <span>أقصى بعد للصورة عند المعالجة:</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{profile.maxImageDimension} بكسل</span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-400">
            <span>مقياس اختزال دقة OCR:</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{(profile.ocrDownscaleFactor * 100).toFixed(0)}%</span>
          </div>
        </div>

        {/* Action Button */}
        <div className="mt-5">
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-md shadow-blue-600/20"
          >
            حفظ وتطبيق الإعدادات
          </button>
        </div>

      </div>
    </div>
  );
};
