import React, { useEffect, useRef, useState } from 'react';
import { Palette, RotateCcw, AlertTriangle, Sun, Moon, ChevronDown, Check } from 'lucide-react';
import {
  aiSettingsService,
  ARABIC_FONT_SIZES,
  ARABIC_TRANSLATION_COLORS,
  getArabicContrastStyle,
  TranslationPreferences
} from '../core/ai/AISettingsService';

interface ArabicTranslationAppearanceControlsProps {
  variant?: 'full' | 'popover';
  className?: string;
}

export const ArabicTranslationAppearanceControls: React.FC<ArabicTranslationAppearanceControlsProps> = ({
  variant = 'full',
  className = ''
}) => {
  const [prefs, setPrefs] = useState<TranslationPreferences>(() => aiSettingsService.getPreferences());
  const [isOpen, setIsOpen] = useState(false);
  const [previewSurface, setPreviewSurface] = useState<'light' | 'dark'>('light');
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return aiSettingsService.subscribePreferences((next) => setPrefs(next));
  }, []);

  useEffect(() => {
    if (variant !== 'popover' || !isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [variant, isOpen]);

  const activeColorMeta =
    ARABIC_TRANSLATION_COLORS.find((c) => c.hex.toUpperCase() === prefs.arabicColor.toUpperCase()) ||
    ARABIC_TRANSLATION_COLORS[0];

  const contrast = getArabicContrastStyle(prefs.arabicColor, false);

  const handleSizeChange = (size: number) => {
    aiSettingsService.setPreferences({ arabicFontSize: size });
  };

  const handleColorChange = (hex: string) => {
    aiSettingsService.setPreferences({ arabicColor: hex });
  };

  const handleReset = () => {
    aiSettingsService.setPreferences({
      arabicFontSize: 20,
      arabicColor: '#FF0000'
    });
  };

  const renderControlsBody = (compact = false) => (
    <div className="space-y-4 text-xs" dir="rtl">
      {/* Font Size Slider & Numeric Readout */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <span className="font-bold text-slate-800 dark:text-slate-100 block">
              حجم خط الترجمة العربية:
            </span>
            {!compact && (
              <span className="text-[11px] text-slate-400">
                ينطبق فوراً على جميع الكلمات العربية المترجمة دون التأثير على النص الإنجليزي
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="arabic-font-size-value"
              className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono font-extrabold tabular-nums text-xs"
            >
              {prefs.arabicFontSize}px
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
              title="إعادة الحجم واللون للافتراضي (20px • الأحمر)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 mb-2">
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">14px</span>
          <input
            type="range"
            min={14}
            max={32}
            step={2}
            value={prefs.arabicFontSize}
            onChange={(e) => handleSizeChange(Number(e.target.value))}
            aria-label="التحكم في حجم خط الترجمة العربية"
            className="flex-1 accent-blue-600 cursor-pointer h-2"
          />
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">32px</span>
        </div>

        {/* Clickable Size Presets (14px..32px) */}
        <div className="flex flex-wrap gap-1.5">
          {ARABIC_FONT_SIZES.map((sz) => {
            const active = prefs.arabicFontSize === sz;
            return (
              <button
                key={sz}
                type="button"
                onClick={() => handleSizeChange(sz)}
                className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold tabular-nums border transition-all ${
                  active
                    ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                }`}
              >
                {sz}px
              </button>
            );
          })}
        </div>
      </div>

      {/* 11 Translation Colors Palette */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="font-bold text-slate-800 dark:text-slate-100">
            لون الكلمات العربية المترجمة:
          </span>
          <span
            data-testid="arabic-color-label"
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300"
          >
            <span
              className="w-3 h-3 rounded-full border border-slate-300 dark:border-slate-600 inline-block"
              style={{ backgroundColor: activeColorMeta.hex }}
            />
            <span>{activeColorMeta.labelAr}</span>
          </span>
        </div>

        <div className={`grid ${compact ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-6'} gap-1.5`}>
          {ARABIC_TRANSLATION_COLORS.map((c) => {
            const isActive = prefs.arabicColor.toUpperCase() === c.hex.toUpperCase();
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleColorChange(c.hex)}
                data-color-id={c.id}
                aria-label={`اختيار اللون ${c.labelAr}`}
                aria-pressed={isActive}
                className={`px-2 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                  isActive
                    ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 ring-2 ring-blue-500/30 shadow-xs'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0 border border-slate-300 dark:border-slate-600 flex items-center justify-center"
                  style={{ backgroundColor: c.hex }}
                >
                  {isActive && (
                    <Check
                      className={`w-2.5 h-2.5 ${
                        c.hex === '#FFFFFF' || c.hex === '#FACC15' || c.hex === '#06B6D4'
                          ? 'text-slate-900'
                          : 'text-white'
                      }`}
                    />
                  )}
                </span>
                <span className="truncate">{c.labelAr}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Preview Panel (Full Mode in Settings) */}
      {!compact && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="font-bold text-slate-800 dark:text-slate-100">
              معاينة فورية لشكل الترجمة العربية:
            </span>
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setPreviewSurface('light')}
                className={`px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                  previewSurface === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <Sun className="w-3 h-3" />
                <span>خلفية فاتحة</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewSurface('dark')}
                className={`px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                  previewSurface === 'dark'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-400'
                }`}
              >
                <Moon className="w-3 h-3" />
                <span>خلفية داكنة</span>
              </button>
            </div>
          </div>

          <div
            data-testid="arabic-preview-card"
            dir="ltr"
            className={`p-4 rounded-2xl border transition-colors flex flex-wrap items-start gap-x-5 gap-y-4 ${
              previewSurface === 'dark'
                ? 'bg-slate-950 border-slate-800 text-slate-100'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          >
            {[
              { en: 'Acute', ar: 'حاد', isPhonetic: false },
              { en: 'myocardial', ar: 'عضلة القلب', isPhonetic: false },
              { en: 'infarction', ar: 'احتشاء', isPhonetic: false },
              { en: 'Zymurgy', ar: 'نطق: زيمورجي', isPhonetic: true }
            ].map((item, idx) => (
              <div key={idx} className="inline-flex flex-col items-center">
                <span className="font-semibold text-[16px] font-sans tracking-tight leading-snug">
                  {item.en}
                </span>
                <span
                  dir="rtl"
                  style={{
                    fontSize: `${prefs.arabicFontSize}px`,
                    color: prefs.arabicColor,
                    textShadow: contrast.textShadow,
                    backgroundColor: contrast.backdropBg !== 'transparent' ? contrast.backdropBg : undefined,
                    padding: contrast.backdropBg !== 'transparent' ? '1px 6px' : undefined,
                    borderRadius: contrast.backdropBg !== 'transparent' ? '6px' : undefined
                  }}
                  className="arabic-translation-text font-bold mt-1 inline-flex items-center gap-1"
                >
                  <span>{item.ar}</span>
                  {item.isPhonetic && (
                    <span
                      title="كلمة نادرة: يُعرض النطق العربي التقريبي"
                      className="inline-flex items-center text-amber-500"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if (variant === 'popover') {
    return (
      <div ref={popoverRef} className={`relative inline-block ${className}`}>
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          data-testid="quick-appearance-trigger"
          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap"
          title="تعديل حجم ولون خط الترجمة العربية فوراً"
        >
          <span
            className="w-3 h-3 rounded-full border border-slate-300 dark:border-slate-600 shrink-0"
            style={{ backgroundColor: activeColorMeta.hex }}
          />
          <Palette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>الخط واللون</span>
          <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400 tabular-nums">
            {prefs.arabicFontSize}px
          </span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {isOpen && (
          <div
            data-testid="quick-appearance-popover"
            className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 w-[310px] sm:w-[350px] max-w-[92vw] z-50 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-4 animate-fadeIn"
          >
            {renderControlsBody(true)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`pt-3 border-t border-slate-100 dark:border-slate-800 ${className}`}>
      <div className="flex items-center gap-2 mb-3">
        <Palette className="w-4 h-4 text-red-500" />
        <h4 className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
          مظهر الترجمة العربية (حجم الخط واللون والتباين التلقائي)
        </h4>
      </div>
      {renderControlsBody(false)}
    </div>
  );
};
