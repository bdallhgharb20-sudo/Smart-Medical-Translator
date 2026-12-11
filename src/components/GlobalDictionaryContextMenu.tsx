import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  BookOpen,
  Volume2,
  Copy,
  Check,
  Star,
  X,
  ExternalLink,
  Sparkles,
  Stethoscope,
  Search,
  Bookmark,
  Layers,
  ArrowUpRight
} from 'lucide-react';
import { medicalDictionaryService, TermLookupResult } from '../core/dictionary/MedicalDictionaryService';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import { translationEngine } from '../core/translation/TranslationEngine';
import { DictionaryTerm } from '../types';

interface PopoverPosition {
  x: number;
  y: number;
  placement: 'top' | 'bottom';
}

interface QuickDefinitionData {
  query: string;
  english: string;
  arabic: string;
  domain: string;
  definition: string;
  isAbbreviation?: boolean;
  expansion?: string;
  isMorphological?: boolean;
  prefixMatch?: string;
  suffixMatch?: string;
  synonyms?: string[];
  examples?: string[];
  isFavorite: boolean;
  termId?: string;
  source: string;
}

interface GlobalDictionaryContextMenuProps {
  onNavigateToDictionary?: (term: string) => void;
}

export const GlobalDictionaryContextMenu: React.FC<GlobalDictionaryContextMenuProps> = ({
  onNavigateToDictionary
}) => {
  // Floating Action Pill State (appears immediately on long-press or text selection)
  const [floatingMenu, setFloatingMenu] = useState<{
    visible: boolean;
    text: string;
    x: number;
    y: number;
  } | null>(null);

  // Definition Pop-up Modal State (shows definition without leaving current screen)
  const [definitionModal, setDefinitionModal] = useState<{
    isOpen: boolean;
    data: QuickDefinitionData | null;
    loading: boolean;
  }>({
    isOpen: false,
    data: null,
    loading: false
  });

  const [copied, setCopied] = useState<boolean>(false);
  const [isFavorited, setIsFavorited] = useState<boolean>(false);

  // Refs for tracking touch long-press
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const longPressTimerRef = useRef<any>(null);
  const floatingMenuRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  /**
   * Helper: extract word at a given viewport coordinate (for mobile touch long-press)
   */
  const getWordAtPoint = (x: number, y: number): string | null => {
    try {
      let range: Range | null = null;
      if (document.caretPositionFromPoint) {
        const pos = document.caretPositionFromPoint(x, y);
        if (pos && pos.offsetNode && pos.offsetNode.nodeType === Node.TEXT_NODE) {
          range = document.createRange();
          range.setStart(pos.offsetNode, pos.offset);
          range.setEnd(pos.offsetNode, pos.offset);
        }
      } else if ((document as any).caretRangeFromPoint) {
        range = (document as any).caretRangeFromPoint(x, y);
      }

      if (range && range.startContainer && range.startContainer.nodeType === Node.TEXT_NODE) {
        const text = range.startContainer.textContent || '';
        const offset = range.startOffset;

        // Search backward for start of word
        let start = offset;
        while (start > 0 && !/[\s,.;:!?()[\]{}"'`«»]/.test(text[start - 1])) {
          start--;
        }

        // Search forward for end of word
        let end = offset;
        while (end < text.length && !/[\s,.;:!?()[\]{}"'`«»]/.test(text[end])) {
          end++;
        }

        const word = text.slice(start, end).trim();
        if (word && word.length >= 2) {
          return word;
        }
      }
    } catch {
      // Fallback
    }
    return null;
  };

  /**
   * Core lookup action: Fetches definition from offline medical dictionary and displays popup
   */
  const lookupWordInDictionary = useCallback(async (rawText: string) => {
    const clean = rawText.trim().replace(/^['"“‘(]+|[,'”’):;.?!]+$/g, '');
    if (!clean) return;

    // Close floating pill and open modal in loading state
    setFloatingMenu(null);
    setDefinitionModal({
      isOpen: true,
      data: null,
      loading: true
    });
    setCopied(false);

    try {
      // 1. Try MedicalDictionaryService lookup (Hitti, abbreviations, morphology)
      const hittiResult: TermLookupResult = medicalDictionaryService.lookup(clean);

      // 2. Try DictionaryService search for richer metadata (synonyms, domain, favorites)
      const directTerm: DictionaryTerm | undefined = dictionaryService.searchTerm(clean);

      // 3. Fallback: Search in full list if not direct match
      const searchMatches = !directTerm ? dictionaryService.search(clean) : [];
      const bestMatch = directTerm || searchMatches[0];

      let resultData: QuickDefinitionData;

      if (hittiResult.found || bestMatch) {
        const english = bestMatch?.english || hittiResult.english || clean;
        const arabic = bestMatch?.arabic || hittiResult.arabic;
        const domain = bestMatch?.domain || hittiResult.domain || 'مصطلح طبي سريري';
        const definition = bestMatch?.definition || hittiResult.definition || 
          `مصطلح طبي معتمد في معجم حتّي الطبي الجديد ضمن مجال ${domain}.`;

        resultData = {
          query: clean,
          english,
          arabic,
          domain,
          definition,
          isAbbreviation: hittiResult.isAbbreviation || (bestMatch?.abbreviations && bestMatch.abbreviations.length > 0),
          expansion: hittiResult.expansion || bestMatch?.abbreviations?.[0],
          isMorphological: hittiResult.isMorphological,
          prefixMatch: hittiResult.prefixMatch,
          suffixMatch: hittiResult.suffixMatch,
          synonyms: bestMatch?.synonyms,
          examples: bestMatch?.examples,
          isFavorite: bestMatch?.isFavorite || false,
          termId: bestMatch?.id,
          source: hittiResult.source === 'hitti_abbreviation' ? 'اختصار سريري معتمد' : 'معجم حتّي الطبي الموحد'
        };
      } else {
        // Fallback to offline translation engine for sentence/term translation
        const transResult = await translationEngine.translateOffline(clean, 'en', 'ar');
        resultData = {
          query: clean,
          english: clean,
          arabic: transResult.translatedText,
          domain: 'ترجمة طبية سريرية فورية',
          definition: `تمت مطابقة وترجمة المفهوم عبر محرك الترجمة الطبي المحلي المدمج.`,
          isFavorite: false,
          source: 'المحرك الطبي المحلي'
        };
      }

      setIsFavorited(resultData.isFavorite);
      setDefinitionModal({
        isOpen: true,
        data: resultData,
        loading: false
      });
    } catch (err) {
      console.warn('Dictionary lookup error:', err);
      setDefinitionModal({
        isOpen: true,
        data: {
          query: clean,
          english: clean,
          arabic: clean,
          domain: 'مصطلح طبي',
          definition: 'تعذر استخراج التعريف في الوقت الحالي.',
          isFavorite: false,
          source: 'النظام المحلي'
        },
        loading: false
      });
    }
  }, []);

  /**
   * Listen to global custom event `smt:lookup-dictionary`
   */
  useEffect(() => {
    const handleCustomLookup = (e: any) => {
      if (e.detail?.text) {
        lookupWordInDictionary(e.detail.text);
      }
    };
    window.addEventListener('smt:lookup-dictionary', handleCustomLookup);
    return () => window.removeEventListener('smt:lookup-dictionary', handleCustomLookup);
  }, [lookupWordInDictionary]);

  /**
   * Global Selection & Touch Event Handlers
   */
  useEffect(() => {
    // 1. Text Selection Change (Desktop & Mobile)
    const handleSelectionChange = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        // Selection cleared
        return;
      }

      const selectedText = selection.toString().trim();
      if (selectedText.length < 2 || selectedText.length > 80) {
        return;
      }

      try {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.height > 0) {
          // Position floating pill above or below selection
          const viewWidth = window.innerWidth;
          let posX = rect.left + rect.width / 2;
          posX = Math.max(70, Math.min(viewWidth - 70, posX));

          const posY = rect.top > 60 ? rect.top - 10 : rect.bottom + 10;

          setFloatingMenu({
            visible: true,
            text: selectedText,
            x: posX,
            y: posY
          });
        }
      } catch {
        // Ignore selection rect errors
      }
    };

    const shouldIgnoreDictTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest('input, textarea, select, [contenteditable="true"], [data-no-dict-menu="true"]')
      );
    };

    // 2. Mobile Long-Press Detection via Touch Events
    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || shouldIgnoreDictTarget(e.target)) return;
      const touch = e.touches[0];
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now()
      };

      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
      }

      // 450ms long press threshold
      longPressTimerRef.current = setTimeout(() => {
        if (!touchStartRef.current) return;
        const currentTouch = touchStartRef.current;

        // Check if text is currently selected
        const selection = window.getSelection()?.toString().trim();
        let targetText = selection;

        // If no text selected, extract word under touch point
        if (!targetText || targetText.length < 2) {
          targetText = getWordAtPoint(currentTouch.x, currentTouch.y) || '';
        }

        if (targetText && targetText.length >= 2 && targetText.length <= 80) {
          // Provide light haptic vibration if supported on phone
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate(35);
            } catch {}
          }

          const viewWidth = window.innerWidth;
          let posX = Math.max(70, Math.min(viewWidth - 70, currentTouch.x));
          const posY = currentTouch.y > 60 ? currentTouch.y - 30 : currentTouch.y + 30;

          setFloatingMenu({
            visible: true,
            text: targetText,
            x: posX,
            y: posY
          });
        }
      }, 450);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartRef.current) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - touchStartRef.current.x);
      const dy = Math.abs(touch.clientY - touchStartRef.current.y);

      // If finger moved more than 10px, it's a scroll, not a long press
      if (dx > 10 || dy > 10) {
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
      }
    };

    const handleTouchEnd = () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      touchStartRef.current = null;
    };

    // 3. Desktop / Android contextmenu event fallback
    const handleContextMenu = (e: MouseEvent) => {
      if (shouldIgnoreDictTarget(e.target)) return;
      const selection = window.getSelection()?.toString().trim();
      let targetText = selection;

      if (!targetText || targetText.length < 2) {
        targetText = getWordAtPoint(e.clientX, e.clientY) || '';
      }

      if (targetText && targetText.length >= 2 && targetText.length <= 80) {
        e.preventDefault(); // Prevent standard browser context menu
        const viewWidth = window.innerWidth;
        let posX = Math.max(70, Math.min(viewWidth - 70, e.clientX));
        const posY = e.clientY > 60 ? e.clientY - 20 : e.clientY + 20;

        setFloatingMenu({
          visible: true,
          text: targetText,
          x: posX,
          y: posY
        });
      }
    };

    // 4. Click outside to dismiss floating action pill
    const handleDocumentClick = (e: MouseEvent) => {
      if (floatingMenuRef.current && !floatingMenuRef.current.contains(e.target as Node)) {
        setFloatingMenu(null);
      }
    };

    // Attach listeners
    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: true });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('mousedown', handleDocumentClick);

    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('mousedown', handleDocumentClick);
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  /**
   * Pronounce word using Web Speech API
   */
  const handlePronounce = (text: string, lang = 'en-US') => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    }
  };

  /**
   * Copy definition to clipboard
   */
  const handleCopyDefinition = () => {
    if (!definitionModal.data) return;
    const item = definitionModal.data;
    const txt = `${item.english} (${item.arabic})\nالمجال: ${item.domain}\nالتعريف: ${item.definition}\nالمصدر: قاموس حتّي الطبي الموحد`;
    navigator.clipboard.writeText(txt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  /**
   * Toggle favorite in dictionary storage
   */
  const handleToggleFavorite = () => {
    if (!definitionModal.data) return;
    const item = definitionModal.data;
    if (item.termId) {
      const nextState = dictionaryService.toggleFavorite(item.termId);
      setIsFavorited(nextState);
    } else {
      // Add custom term as favorite if not in main list
      const added = dictionaryService.addCustomTerm({
        english: item.english,
        arabic: item.arabic,
        definition: item.definition,
        domain: item.domain
      });
      dictionaryService.toggleFavorite(added.id);
      setIsFavorited(true);
    }
  };

  /**
   * Optional full dictionary navigation (user choice)
   */
  const handleFullDictionary = () => {
    if (definitionModal.data) {
      const term = definitionModal.data.english;
      setDefinitionModal({ isOpen: false, data: null, loading: false });
      onNavigateToDictionary?.(term);
    }
  };

  return (
    <>
      {/* 1. Floating Quick Action Pill near long-press / text selection */}
      {floatingMenu && floatingMenu.visible && (
        <div
          ref={floatingMenuRef}
          style={{
            position: 'fixed',
            left: `${floatingMenu.x}px`,
            top: `${floatingMenu.y}px`,
            transform: 'translate(-50%, -100%)',
            zIndex: 9999
          }}
          className="animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center gap-1 bg-slate-900/95 dark:bg-slate-900/95 text-white p-1 rounded-2xl shadow-2xl border border-cyan-500/40 backdrop-blur-md">
            {/* Primary Action: Look up in Dictionary */}
            <button
              onClick={() => lookupWordInDictionary(floatingMenu.text)}
              className="px-3 py-1.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md transition-all active:scale-95"
            >
              <BookOpen className="w-3.5 h-3.5 text-cyan-200" />
              <span>بحث في القاموس</span>
            </button>

            {/* Quick Speak */}
            <button
              onClick={() => handlePronounce(floatingMenu.text)}
              className="p-1.5 text-slate-300 hover:text-cyan-400 hover:bg-slate-800 rounded-xl transition-colors"
              title="نطق المصطلح"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>

            {/* Quick Copy */}
            <button
              onClick={() => {
                navigator.clipboard.writeText(floatingMenu.text);
                setFloatingMenu(null);
              }}
              className="p-1.5 text-slate-300 hover:text-emerald-400 hover:bg-slate-800 rounded-xl transition-colors"
              title="نسخ النص"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>

            {/* Close */}
            <button
              onClick={() => setFloatingMenu(null)}
              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-xl transition-colors"
              title="إغلاق"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Quick Definition Pop-up Modal (Keeps user on the current screen without navigating) */}
      {definitionModal.isOpen && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-fadeIn">
          {/* Backdrop click to dismiss without navigation */}
          <div
            className="absolute inset-0"
            onClick={() => setDefinitionModal({ isOpen: false, data: null, loading: false })}
          />

          <div
            ref={modalRef}
            className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col z-10 transition-all max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-cyan-600/10 via-blue-600/5 to-transparent border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-cyan-600 dark:text-cyan-400 tracking-wider uppercase">
                    معجم حتّي الطبي السريع
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    استعراض فوري دون مغادرة الصفحة
                  </span>
                </div>
              </div>

              {/* Close Button */}
              <button
                onClick={() => setDefinitionModal({ isOpen: false, data: null, loading: false })}
                className="p-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
                title="إغلاق والعودة للقراءة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {definitionModal.loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3">
                  <Sparkles className="w-8 h-8 text-cyan-600 animate-spin" />
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    جاري البحث في قاعدة بيانات قاموس حتّي الطبي الموحد...
                  </p>
                </div>
              ) : definitionModal.data ? (
                <>
                  {/* Term English & Arabic Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                          {definitionModal.data.english}
                        </h2>
                        <button
                          onClick={() => handlePronounce(definitionModal.data!.english)}
                          className="p-1.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-100 transition-colors"
                          title="استمع للنطق الصحيح"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="text-lg font-bold text-cyan-600 dark:text-cyan-400">
                        {definitionModal.data.arabic}
                      </div>
                    </div>

                    {/* Domain Badge */}
                    <span className="px-3 py-1 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 font-bold text-xs border border-cyan-200 dark:border-cyan-800/60 shrink-0">
                      {definitionModal.data.domain}
                    </span>
                  </div>

                  {/* Abbreviation or Morphology Notice */}
                  {definitionModal.data.isAbbreviation && definitionModal.data.expansion && (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl text-xs space-y-1">
                      <span className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-400 block">
                        الاسم الطبي الكامل (Expansion):
                      </span>
                      <p className="font-bold text-slate-800 dark:text-amber-200">
                        {definitionModal.data.expansion}
                      </p>
                    </div>
                  )}

                  {definitionModal.data.isMorphological && (
                    <div className="p-3 bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800/60 rounded-2xl text-xs space-y-1">
                      <span className="text-[10px] font-black text-violet-700 dark:text-violet-400 block">
                        التفكيك الصرفي للبادئة واللاحقة الطبية:
                      </span>
                      <p className="font-bold text-slate-800 dark:text-violet-200">
                        {definitionModal.data.prefixMatch && `سابقة: ${definitionModal.data.prefixMatch} `}
                        {definitionModal.data.suffixMatch && `| لاحقة: ${definitionModal.data.suffixMatch}`}
                      </p>
                    </div>
                  )}

                  {/* Clinical Definition */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-400 dark:text-slate-500 block">
                      التعريف الطبي السريري المعتمد:
                    </span>
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed font-sans">
                      {definitionModal.data.definition}
                    </div>
                  </div>

                  {/* Synonyms / Examples */}
                  {definitionModal.data.synonyms && definitionModal.data.synonyms.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-400 block">مرادفات سريرية:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {definitionModal.data.synonyms.map((syn, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {syn}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Source Footer */}
                  <div className="pt-2 flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                      <span>المصدر: {definitionModal.data.source}</span>
                    </span>
                    <span className="text-emerald-500 font-bold flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      <span>متاح دون اتصال (Offline)</span>
                    </span>
                  </div>
                </>
              ) : null}
            </div>

            {/* Bottom Actions Bar */}
            {definitionModal.data && (
              <div className="p-4 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  {/* Bookmark / Favorite */}
                  <button
                    onClick={handleToggleFavorite}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                      isFavorited
                        ? 'bg-amber-500 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${isFavorited ? 'fill-current' : ''}`} />
                    <span>{isFavorited ? 'محفوظ في المفضلة' : 'حفظ بالمفضلة'}</span>
                  </button>

                  {/* Copy Definition */}
                  <button
                    onClick={handleCopyDefinition}
                    className="px-3 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {/* Optional: Full Dictionary Navigation */}
                  {onNavigateToDictionary && (
                    <button
                      onClick={handleFullDictionary}
                      className="px-3 py-2 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                      title="فتح المصطلح في صفحة القاموس المستقلة"
                    >
                      <span>صفحة القاموس</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Done / Close without navigating */}
                  <button
                    onClick={() => setDefinitionModal({ isOpen: false, data: null, loading: false })}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-cyan-600/20"
                  >
                    متابعة القراءة
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
