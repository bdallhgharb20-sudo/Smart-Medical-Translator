import React, { useState, useEffect } from 'react';
import {
  ArrowLeftRight,
  Copy,
  Check,
  Volume2,
  Trash2,
  BookmarkPlus,
  BookOpen,
  Sparkles,
  GraduationCap,
  Download,
  AlertCircle,
  Stethoscope,
  History,
  Clock,
  X,
  Key
} from 'lucide-react';
import { AppConnectivityMode, TranslationMode, TranslationResult } from '../types';
import { translationEngine } from '../core/translation/TranslationEngine';
import { medicalTranslationEngine } from '../core/translation/MedicalTranslationEngine';
import { libraryStorage } from '../core/storage/LibraryStorage';
import { ExportManager } from '../core/export/ExportManager';
import { searchHistoryService, SearchHistoryEntry } from '../core/storage/SearchHistoryService';
import { SupportChannels } from '../components/SupportChannels';
import { aiSettingsService } from '../core/ai/AISettingsService';
import { InterlinearWordView, InterlinearWordToken } from '../components/InterlinearWordView';
import { ArabicTranslationAppearanceControls } from '../components/ArabicTranslationAppearanceControls';
import { cleanExtractedMedicalLines } from '../core/translation/textCleaner';

interface TranslateScreenProps {
  connectivity: AppConnectivityMode;
  initialText?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
  onOpenAIKeyModal?: () => void;
}

export const TranslateScreen: React.FC<TranslateScreenProps> = ({
  connectivity,
  initialText,
  onNavigateTo,
  onOpenAIKeyModal
}) => {
  const [sourceLang, setSourceLang] = useState<'en' | 'ar'>('en');
  const [targetLang, setTargetLang] = useState<'ar' | 'en'>('ar');
  const [inputText, setInputText] = useState<string>(
    initialText ||
    'Fertilization occurs when a spermatozoon fuses with an ovum in the ampulla of the fallopian tube, yielding a diploid zygote.'
  );
  const [translatedText, setTranslatedText] = useState<string>('');
  const [mode, setMode] = useState<TranslationMode>('medical');
  const [viewStyle, setViewStyle] = useState<'interlinear' | 'fluent' | 'both'>('interlinear');
  const [interlinearTokens, setInterlinearTokens] = useState<InterlinearWordToken[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [resultData, setResultData] = useState<TranslationResult | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  // Translation history state
  const [historyList, setHistoryList] = useState<SearchHistoryEntry[]>(searchHistoryService.getHistory());
  const [showHistory, setShowHistory] = useState<boolean>(false);

  useEffect(() => {
    if (initialText && initialText.trim()) {
      setInputText(initialText);
      handleTranslate(initialText);
    }
  }, [initialText]);

  useEffect(() => {
    return searchHistoryService.subscribe(() => {
      setHistoryList([...searchHistoryService.getHistory()]);
    });
  }, []);

  // Pre-populate interlinear tokens on initial mount or when input text changes cleanly
  useEffect(() => {
    if (sourceLang === 'en' && inputText.trim()) {
      const cleanedLines = cleanExtractedMedicalLines(inputText, 'en');

      const builtTokens: InterlinearWordToken[] = [];
      let offset = 0;
      cleanedLines.forEach((lineStr, lineIdx) => {
        const lineToks = medicalTranslationEngine.tokenizeSentence(lineStr, offset, undefined, lineIdx);
        offset += lineToks.length;
        lineToks.forEach(t => {
          builtTokens.push({
            english: t.english,
            arabic: t.arabic,
            cleanText: t.cleanText,
            isMedicalTerm: t.isMedicalTerm,
            domain: t.domain,
            definition: t.definition,
            lineIndex: t.lineIndex,
            needsReview: t.needsReview,
            isPhoneticFallback: t.isPhoneticFallback
          });
        });
      });
      setInterlinearTokens(builtTokens);
    } else if (!inputText.trim() || sourceLang !== 'en') {
      setInterlinearTokens([]);
    }
  }, [inputText, sourceLang]);

  const handleTranslate = async (overrideText?: string) => {
    const activeText = typeof overrideText === 'string' ? overrideText : inputText;
    if (!activeText.trim()) return;
    setLoading(true);
    // مسح المعاينة السابقة تماماً لمنع أي تراكم
    setInterlinearTokens([]);
    setTranslatedText('');
    setResultData(null);

    try {
      // 1. Compute full sentence translation
      const res = await translationEngine.translate({
        text: activeText,
        sourceLang,
        targetLang,
        mode,
        connectivity
      });
      setResultData(res);
      setTranslatedText(res.translatedText);

      // 2. Compute cleaned, typo-corrected interlinear word-by-word tokens with lineIndex
      if (sourceLang === 'en') {
        const medDoc = await medicalTranslationEngine.translateText(activeText, {
          connectivity,
          mode,
          jobId: `trans_screen_${Date.now()}`,
          skipOnlineSentenceRefinement: true
        });
        const mappedTokens: InterlinearWordToken[] = medDoc.allWords.map(w => ({
          english: w.english,
          arabic: w.arabic,
          cleanText: w.cleanText,
          isMedicalTerm: w.isMedicalTerm,
          domain: w.domain,
          definition: w.definition,
          lineIndex: w.lineIndex,
          needsReview: w.needsReview,
          isPhoneticFallback: w.isPhoneticFallback
        }));
        setInterlinearTokens(mappedTokens);
      } else {
        setInterlinearTokens([]);
      }

      searchHistoryService.addEntry(activeText.trim(), 'translation', mode);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSwapLanguages = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setInputText(translatedText);
    setTranslatedText(inputText);
    setResultData(null);
  };

  const handleSpeak = (text: string, lang: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleCopy = () => {
    if (!translatedText) return;
    navigator.clipboard.writeText(translatedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveToLibrary = () => {
    if (!inputText.trim() || !translatedText.trim()) return;
    libraryStorage.addItem({
      title: `ترجمة طبية: ${inputText.slice(0, 35)}...`,
      type: 'text',
      sourceLang,
      status: 'completed',
      progressPercent: 100,
      category: resultData?.extractedTerms[0]?.domain || 'علم الأجنة',
      originalContent: inputText,
      translatedContent: translatedText,
      summary: resultData?.notes || 'تمت المعالجة بواسطة المحرك الطبي الذكي.',
      isFavorite: false
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleSelectHistoryItem = (query: string) => {
    setInputText(query);
    setShowHistory(false);
  };

  return (
    <div className="pb-24 pt-4 px-4 sm:px-6 max-w-4xl mx-auto animate-fadeIn">
      
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-blue-600" />
            <span>الترجمة الطبية الثنائية المباشرة</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ترجمة دقيقة للمصطلحات، الأمراض، الأدوية، والجرعات مع سجل لتاريخ البحث والترجمة
          </p>
        </div>

        {/* Translation Mode, Quick Appearance & History Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <ArabicTranslationAppearanceControls variant="popover" />
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 ${
              showHistory
                ? 'bg-blue-50 dark:bg-blue-950 border-blue-400 text-blue-700 dark:text-blue-300'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
            title="تاريخ وسجل الترجمات"
          >
            <History className="w-3.5 h-3.5 text-blue-600" />
            <span>سجل الترجمة ({historyList.length})</span>
          </button>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {[
              { id: 'medical' as TranslationMode, label: 'سريرية' },
              { id: 'academic' as TranslationMode, label: 'أكاديمية' },
              { id: 'general' as TranslationMode, label: 'عامة' }
            ].map(m => (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  mode === m.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search & Translation History Collapsible Panel */}
      {showHistory && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-blue-200 dark:border-blue-900 mb-4 shadow-sm animate-fadeIn">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              <span>تاريخ وسجل النصوص والكلمات المترجمة مؤخراً:</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => searchHistoryService.clearHistory()}
                className="text-[11px] text-red-500 hover:text-red-700 flex items-center gap-1 font-semibold"
              >
                <Trash2 className="w-3 h-3" />
                <span>مسح السجل</span>
              </button>
              <button
                onClick={() => setShowHistory(false)}
                className="text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pt-1">
            {historyList.map(entry => (
              <div
                key={entry.id}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs transition-colors hover:border-blue-400"
              >
                <button
                  onClick={() => handleSelectHistoryItem(entry.query)}
                  className="font-medium truncate max-w-[200px] sm:max-w-xs text-right"
                  title={entry.query}
                >
                  {entry.query}
                </button>
                <span className="text-[10px] text-slate-400 font-normal pr-1 border-r border-slate-200 dark:border-slate-700">
                  {entry.formattedDate}
                </span>
                <button
                  onClick={() => searchHistoryService.deleteEntry(entry.id)}
                  className="text-slate-400 hover:text-red-500 mr-1 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Language Switcher Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 mb-4 flex items-center justify-between shadow-xs">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-3">
          {sourceLang === 'en' ? 'اللغة الإنجليزية (English)' : 'اللغة العربية'}
        </span>

        <button
          onClick={handleSwapLanguages}
          className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-transform active:rotate-180"
          title="تبديل لغة المصدر والهدف"
        >
          <ArrowLeftRight className="w-4 h-4" />
        </button>

        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-3">
          {targetLang === 'ar' ? 'اللغة العربية' : 'اللغة الإنجليزية (English)'}
        </span>
      </div>

      {/* Two-Pane Translation Box */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        
        {/* Source Text Box */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 mb-2">
              <span className="text-[11px] font-bold text-slate-400">النص الأصلي (Source)</span>
              <button
                onClick={() => {
                  setInputText('');
                  setInterlinearTokens([]);
                  setTranslatedText('');
                  setResultData(null);
                }}
                className="text-[11px] text-slate-400 hover:text-red-500 flex items-center gap-1"
                title="مسح النص"
              >
                <Trash2 className="w-3 h-3" />
                <span>مسح</span>
              </button>
            </div>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="اكتب أو الصق النص الطبي هنا..."
              rows={6}
              className="w-full bg-transparent text-sm text-slate-800 dark:text-slate-100 outline-none resize-none leading-relaxed placeholder:text-slate-400"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 mt-2">
            <span className="text-[11px] text-slate-400">{inputText.length} حرف</span>
            <button
              onClick={() => handleSpeak(inputText, sourceLang)}
              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              title="نطق النص"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Target Translated Text Box */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between shadow-xs relative">
          <div>
            <div className="flex flex-wrap items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 mb-2 gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-red-600 dark:text-red-400">
                  {viewStyle === 'interlinear' ? 'الترجمة بين السطور كلمة بكلمة' : 'الترجمة الطبية المعيارية'}
                </span>
                {resultData?.sourceEngine && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                    {resultData.sourceEngine === 'offline_engine' ? 'المحرك المحلي' : 'السحابي (AI)'}
                  </span>
                )}
              </div>

              {/* View Style Switcher (Interlinear is Default) */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px]">
                <button
                  onClick={() => setViewStyle('interlinear')}
                  className={`px-2 py-0.5 rounded font-bold transition-all ${
                    viewStyle === 'interlinear'
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                  title="الترجمة بين السطور كلمة بكلمة (النمط المرجعي)"
                >
                  بين السطور
                </button>
                <button
                  onClick={() => setViewStyle('fluent')}
                  className={`px-2 py-0.5 rounded font-bold transition-all ${
                    viewStyle === 'fluent'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                  title="الترجمة السلسة للفقرة"
                >
                  فقرة
                </button>
                <button
                  onClick={() => setViewStyle('both')}
                  className={`px-2 py-0.5 rounded font-bold transition-all ${
                    viewStyle === 'both'
                      ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                  title="عرض النمطين معاً"
                >
                  معاً
                </button>
              </div>
            </div>

            {loading ? (
              <div className="h-36 flex flex-col items-center justify-center gap-2 text-slate-400">
                <div className="w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">جاري تفكيك وترجمة الكلمات بين السطور...</span>
              </div>
            ) : (
              <div className="min-h-36">
                {sourceLang === 'en' && interlinearTokens.length > 0 ? (
                  <div className="space-y-3">
                    {(viewStyle === 'interlinear' || viewStyle === 'both') && (
                      <InterlinearWordView
                        tokens={interlinearTokens}
                        originalText={inputText}
                        fullTranslation={translatedText}
                        showToolbar={false}
                        onTermClick={(term) => onNavigateTo('dictionary', { searchQuery: term })}
                      />
                    )}
                    {(viewStyle === 'fluent' || viewStyle === 'both') && translatedText && (
                      <div className={`p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-bold ${viewStyle === 'both' ? 'mt-2' : ''}`} dir="rtl">
                        <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 block mb-1">
                          الترجمة العربية السلسة:
                        </span>
                        {translatedText}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
                    {translatedText || (
                      <span className="text-slate-400 text-xs italic">
                        ستظهر الترجمة الطبية الدقيقة هنا عند الضغط على زر الترجمة...
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 mt-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopy}
                disabled={!translatedText}
                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-40"
                title="نسخ الترجمة"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                onClick={() => handleSpeak(translatedText, targetLang)}
                disabled={!translatedText}
                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-40"
                title="نطق الترجمة بالعربية"
              >
                <Volume2 className="w-4 h-4" />
              </button>
              <button
                onClick={handleSaveToLibrary}
                disabled={!translatedText}
                className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-40"
                title="حفظ في مكتبتي"
              >
                <BookmarkPlus className="w-4 h-4" />
              </button>
            </div>

            {saveSuccess && (
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 animate-fadeIn">
                تم الحفظ في مكتبتي!
              </span>
            )}
          </div>
        </div>

      </div>

      {/* Main Action Bar */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <button
          onClick={() => handleTranslate()}
          disabled={loading || !inputText.trim()}
          className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm shadow-md shadow-blue-600/20 transition-all flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>ترجمة النص الطبي</span>
        </button>

        <button
          onClick={() => onNavigateTo('word_by_word', { initialText: inputText })}
          className="px-4 py-3 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded-xl text-xs font-bold hover:bg-purple-100 transition-colors flex items-center gap-2"
        >
          <BookOpen className="w-4 h-4" />
          <span>ترجمة تعليمية كلمة بكلمة</span>
        </button>

        <button
          onClick={() => onNavigateTo('lecture_explainer', { initialText: inputText })}
          className="px-4 py-3 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold hover:bg-amber-100 transition-colors flex items-center gap-2"
        >
          <GraduationCap className="w-4 h-4" />
          <span>شرح المفهوم كاملاً</span>
        </button>
      </div>

      {/* Extracted Medical Terminology Panel */}
      {resultData?.extractedTerms && resultData.extractedTerms.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Stethoscope className="w-4 h-4 text-red-500" />
              <span>المصطلحات الطبية المكتشفة في النص ({resultData.extractedTerms.length}):</span>
            </h3>
            <span className="text-[11px] text-slate-400">انقر على المصطلح للانتقال إلى القاموس الطبي</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {resultData.extractedTerms.map((t, idx) => (
              <div
                key={idx}
                onClick={() => onNavigateTo('dictionary', { searchQuery: t.term })}
                className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{t.term}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200 font-semibold">
                    {t.domain || 'طبي'}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{t.arabic}</div>
                {t.definition && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {t.definition}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Clarifications / Clinical Context notes */}
      {resultData?.notes && (
        <div className="p-4 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-2xl flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200 mb-6">
          <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold mb-0.5">ملاحظة سياقية طبية:</div>
            <p className="leading-relaxed text-blue-800 dark:text-blue-300">{resultData.notes}</p>
          </div>
        </div>
      )}

      {/* Direct WhatsApp and Facebook Support Channels */}
      <SupportChannels className="mt-8" />

    </div>
  );
};
