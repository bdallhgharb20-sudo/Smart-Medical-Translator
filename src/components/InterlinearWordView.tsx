import React, { useEffect, useState } from 'react';
import { Volume2, Copy, Check, Stethoscope, AlertTriangle, X } from 'lucide-react';
import {
  aiSettingsService,
  getArabicContrastStyle,
  TranslationPreferences
} from '../core/ai/AISettingsService';
import { ArabicTranslationAppearanceControls } from './ArabicTranslationAppearanceControls';

export interface InterlinearWordToken {
  english: string;
  arabic: string;
  cleanText?: string;
  isMedicalTerm?: boolean;
  domain?: string;
  definition?: string;
  partOfSpeech?: string;
  punctuation?: string;
  lineIndex?: number;
  needsReview?: boolean;
  isPhoneticFallback?: boolean;
}

interface InterlinearWordViewProps {
  tokens: InterlinearWordToken[];
  originalText?: string;
  fullTranslation?: string;
  explanation?: string;
  textColor?: string;
  className?: string;
  showToolbar?: boolean;
  onTermClick?: (term: string) => void;
}

export const InterlinearWordView: React.FC<InterlinearWordViewProps> = ({
  tokens,
  originalText,
  fullTranslation,
  explanation,
  textColor,
  className = '',
  showToolbar = true,
  onTermClick
}) => {
  const [copiedType, setCopiedType] = useState<'original' | 'interlinear' | 'full' | null>(null);
  const [activeToken, setActiveToken] = useState<InterlinearWordToken | null>(null);
  const [fontSizeOffset, setFontSizeOffset] = useState<number>(0);
  const [showFullSentence, setShowFullSentence] = useState<boolean>(false);
  const [showExplanation, setShowExplanation] = useState<boolean>(false);
  const [prefs, setPrefs] = useState<TranslationPreferences>(() => aiSettingsService.getPreferences());

  useEffect(() => {
    return aiSettingsService.subscribePreferences((next) => setPrefs(next));
  }, []);

  const activeColor = textColor || prefs.arabicColor;
  const computedArabicPx = Math.max(12, prefs.arabicFontSize + fontSizeOffset);
  const contrast = getArabicContrastStyle(activeColor, false);

  // Clean and sanitize gloss text (strip brackets, replacement glyphs)
  const sanitizeGloss = (gloss: string): string => {
    if (!gloss) return '';
    return gloss
      .replace(/^\[مراجعة:\s*|\]$/g, '')
      .replace(/[\uFFFD\u25A0\u25A1\u25AF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const formatDisplayArabic = (token: InterlinearWordToken): { text: string; isPhonetic: boolean; isMissing: boolean } => {
    const rawGloss = sanitizeGloss(token.arabic);
    const isMissing = !rawGloss || rawGloss === '—';
    const isPhonetic = Boolean(token.isPhoneticFallback || token.needsReview || rawGloss.startsWith('نطق:'));
    if (isMissing) {
      return { text: '—', isPhonetic: false, isMissing: true };
    }
    if (isPhonetic && !rawGloss.startsWith('نطق:')) {
      return { text: `نطق: ${rawGloss}`, isPhonetic: true, isMissing: false };
    }
    return { text: rawGloss, isPhonetic, isMissing: false };
  };

  const handleSpeak = (text: string, lang = 'en-US') => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      window.speechSynthesis.speak(u);
    }
  };

  const handleCopyInterlinear = () => {
    const formatted = tokens
      .map(t => `${t.english}\n(${sanitizeGloss(t.arabic)})`)
      .join('\n\n');
    navigator.clipboard.writeText(formatted);
    setCopiedType('interlinear');
    setTimeout(() => setCopiedType(null), 2000);
  };

  const flowGapClass =
    computedArabicPx >= 26
      ? 'gap-x-5 sm:gap-x-6 gap-y-7'
      : computedArabicPx >= 22
      ? 'gap-x-4 sm:gap-x-5 gap-y-6'
      : 'gap-x-3.5 sm:gap-x-4 gap-y-5';

  return (
    <div className={`relative select-text ${className}`}>
      
      {/* Top Toolbar (Optional) */}
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-slate-800 dark:text-slate-200">
              الترجمة بين السطور كلمة بكلمة
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <ArabicTranslationAppearanceControls variant="popover" />

            {/* Local Quick Offset */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setFontSizeOffset(prev => Math.max(-4, prev - 2))}
                className="px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                title="تصغير مؤقت"
              >
                A-
              </button>
              <span className="px-1 text-slate-500 font-mono text-[10px] tabular-nums">
                {computedArabicPx}px
              </span>
              <button
                type="button"
                onClick={() => setFontSizeOffset(prev => Math.min(8, prev + 2))}
                className="px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                title="تكبير مؤقت"
              >
                A+
              </button>
            </div>

            {/* Speech */}
            {originalText && (
              <button
                type="button"
                onClick={() => handleSpeak(originalText, 'en-US')}
                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                title="استماع للنص الإنجليزي"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Copy options */}
            <button
              type="button"
              onClick={handleCopyInterlinear}
              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors"
              title="نسخ الترجمة كلمة بكلمة"
            >
              {copiedType === 'interlinear' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span className="text-emerald-600">تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>نسخ الترجمة</span>
                </>
              )}
            </button>

            {fullTranslation && (
              <button
                type="button"
                onClick={() => setShowFullSentence(prev => !prev)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  showFullSentence
                    ? 'bg-blue-600 text-white'
                    : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100'
                }`}
              >
                {showFullSentence ? 'إخفاء الجملة' : 'عرض الجملة'}
              </button>
            )}

            {explanation && (
              <button
                type="button"
                onClick={() => setShowExplanation(prev => !prev)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  showExplanation
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                }`}
              >
                {showExplanation ? 'إخفاء الشرح' : 'الشرح الطبي'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Interlinear Continuous Flow */}
      {(() => {
        if (!tokens || tokens.length === 0) {
          return (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              لم يتم العثور على نص إنجليزي صالح بعد التنظيف.
            </div>
          );
        }

        const hasLineGroups = tokens.some(t => typeof t.lineIndex === 'number');
        const lineGroups: InterlinearWordToken[][] = [];

        if (hasLineGroups) {
          const map = new Map<number, InterlinearWordToken[]>();
          tokens.forEach(tok => {
            const lIdx = typeof tok.lineIndex === 'number' ? tok.lineIndex : 0;
            const arr = map.get(lIdx) || [];
            arr.push(tok);
            map.set(lIdx, arr);
          });
          Array.from(map.keys())
            .sort((a, b) => a - b)
            .forEach(k => {
              const g = map.get(k);
              if (g && g.length > 0) lineGroups.push(g);
            });
        } else {
          lineGroups.push(tokens);
        }

        return (
          <div className="py-2" dir="ltr">
            {lineGroups.map((rowTokens, rowIdx) => (
              <div
                key={rowIdx}
                className={`flex flex-wrap items-start ${flowGapClass} leading-none ${
                  lineGroups.length > 1 && rowIdx < lineGroups.length - 1
                    ? 'pb-4 mb-5 border-b border-dashed border-slate-200/80 dark:border-slate-800/80'
                    : ''
                }`}
              >
                {rowTokens.map((token, idx) => {
                  const display = formatDisplayArabic(token);
                  const isMedical = Boolean(token.isMedicalTerm || token.definition || token.domain);

                  return (
                    <div
                      key={`${rowIdx}-${idx}`}
                      onClick={() => {
                        if (token.definition || token.domain || display.isPhonetic) {
                          setActiveToken(token);
                        }
                        if (onTermClick && !display.isPhonetic) {
                          onTermClick(token.english);
                        }
                      }}
                      className={`inline-flex flex-col items-center justify-start min-w-fit transition-opacity group cursor-pointer ${
                        isMedical ? 'hover:opacity-85' : ''
                      }`}
                      title={
                        display.isPhonetic
                          ? `${token.english} ➔ ${display.text} (نطق تقريبي: كلمة نادرة أوفلاين)`
                          : token.definition || `${token.english} ← ${display.isMissing ? 'غير متوفر' : display.text}`
                      }
                    >
                      {/* Original English Word (100% Untouched Font & Content) */}
                      <span
                        style={{ fontSize: `${Math.max(14, 16 + Math.round(fontSizeOffset * 0.5))}px` }}
                        className="font-semibold text-slate-900 dark:text-slate-100 font-sans tracking-tight text-center whitespace-nowrap leading-snug select-text"
                      >
                        {token.english}
                      </span>

                      {/* Styled Arabic Translation directly underneath */}
                      <span
                        style={{
                          color: display.isMissing ? undefined : activeColor,
                          fontSize: `${computedArabicPx}px`,
                          textShadow: display.isMissing ? undefined : contrast.textShadow,
                          backgroundColor:
                            !display.isMissing && contrast.backdropBg !== 'transparent'
                              ? contrast.backdropBg
                              : undefined,
                          padding:
                            !display.isMissing && contrast.backdropBg !== 'transparent'
                              ? '1px 6px'
                              : undefined,
                          borderRadius:
                            !display.isMissing && contrast.backdropBg !== 'transparent'
                              ? '6px'
                              : undefined
                        }}
                        className={`arabic-translation-text font-bold leading-snug select-text text-center mt-1 inline-flex items-center gap-1 ${
                          display.text.length > 18 ? 'whitespace-normal max-w-[220px]' : 'whitespace-nowrap'
                        } ${display.isMissing ? 'text-slate-400 dark:text-slate-500 italic' : ''}`}
                        dir="rtl"
                      >
                        <span>{display.text}</span>
                        {display.isPhonetic && (
                          <span
                            data-testid="phonetic-alert-badge"
                            className="inline-flex items-center text-amber-500 shrink-0"
                            title="تنبيه: كلمة نادرة أوفلاين — يتم عرض النطق التقريبي بالعربية"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        );
      })()}

      {/* Term Detail Popover (Appears on clicking medical term or phonetic fallback) */}
      {activeToken && (
        <div className="mt-3 p-3.5 bg-slate-900 text-white rounded-2xl border border-slate-700 shadow-xl flex items-start justify-between gap-3 animate-fadeIn text-right" dir="rtl">
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {(activeToken.isPhoneticFallback || activeToken.needsReview) ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <Stethoscope className="w-4 h-4 text-sky-400 shrink-0" />
              )}
              <span className="font-extrabold text-sm text-sky-300 font-mono" dir="ltr">
                {activeToken.english}
              </span>
              <span className="text-xs text-slate-300 font-bold">
                ➔ {formatDisplayArabic(activeToken).text}
              </span>
              {activeToken.domain && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-900/80 text-blue-200 font-semibold">
                  {activeToken.domain}
                </span>
              )}
            </div>
            {(activeToken.isPhoneticFallback || activeToken.needsReview) && (
              <p className="text-xs text-amber-300 leading-relaxed mt-1">
                تنبيه: لم تتوفر ترجمة قاموسية دقيقة لهذه الكلمة النادرة أوفلاين، لذا تم عرض النطق العربي التقريبي حفاظاً على دقة المعلومة.
              </p>
            )}
            {activeToken.definition && (
              <p className="text-xs text-slate-300 leading-relaxed mt-1">
                {activeToken.definition}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveToken(null)}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Optional Full Sentence Translation Drawer */}
      {showFullSentence && fullTranslation && (
        <div className="mt-3 p-3.5 bg-blue-50/90 dark:bg-blue-950/40 rounded-2xl border border-blue-200 dark:border-blue-900 text-right animate-fadeIn" dir="rtl">
          <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 block mb-1">
            الترجمة العربية المتكاملة للجملة:
          </span>
          <p className="arabic-translation-text text-xs sm:text-sm font-bold text-blue-950 dark:text-blue-100 leading-relaxed select-text">
            {fullTranslation}
          </p>
        </div>
      )}

      {/* Optional Medical Explanation Drawer */}
      {showExplanation && explanation && (
        <div className="mt-3 p-3.5 bg-emerald-50/90 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-900 text-right animate-fadeIn" dir="rtl">
          <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 block mb-1">
            الشرح الطبي والسريري المبسط:
          </span>
          <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed select-text">
            {explanation}
          </p>
        </div>
      )}

    </div>
  );
};
