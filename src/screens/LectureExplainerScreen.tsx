import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Sparkles,
  BookOpen,
  CheckCircle,
  HelpCircle,
  Stethoscope,
  ChevronDown,
  ChevronUp,
  Download,
  AlertCircle
} from 'lucide-react';
import { AppConnectivityMode, LectureExplanation } from '../types';
import { translationEngine } from '../core/translation/TranslationEngine';
import { ExportManager } from '../core/export/ExportManager';
import {
  aiSettingsService,
  ExplanationDepth,
  SpecialtyFocus,
  TranslationPreferences
} from '../core/ai/AISettingsService';

interface LectureExplainerScreenProps {
  connectivity: AppConnectivityMode;
  initialText?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

export const LectureExplainerScreen: React.FC<LectureExplainerScreenProps> = ({
  connectivity,
  initialText,
  onNavigateTo
}) => {
  const [inputText, setInputText] = useState<string>(
    initialText ||
      `Cell Membrane and Transport Mechanisms:
The plasma membrane is a lipid bilayer that separates the interior of all cells from the outside environment. It contains integral membrane proteins that function as ion channels and carrier molecules.

Primary active transport directly uses adenosine triphosphate (ATP) to transport molecules across a membrane against their concentration gradient. The sodium-potassium pump (Na+/K+-ATPase) maintains the resting membrane potential by pumping 3 Na+ ions out of the cell for every 2 K+ ions pumped into the cell.`
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [explanation, setExplanation] = useState<LectureExplanation | null>(null);
  const [expandedSectionId, setExpandedSectionId] = useState<string | null>('sec-0');
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [showQuizResults, setShowQuizResults] = useState<boolean>(false);
  const [aiPrefs, setAiPrefs] = useState<TranslationPreferences>(() => aiSettingsService.getPreferences());

  useEffect(() => {
    return aiSettingsService.subscribePreferences(setAiPrefs);
  }, []);

  useEffect(() => {
    if (initialText && initialText.trim()) {
      setInputText(initialText);
    }
  }, [initialText]);

  const handleExplain = async () => {
    if (!inputText.trim()) return;
    setLoading(true);
    try {
      const res = await translationEngine.explainLecture({
        text: inputText,
        connectivity
      });
      setExplanation(res);
      if (res.sections.length > 0) {
        setExpandedSectionId(res.sections[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleExportExplanation = () => {
    if (!explanation) return;
    let exportText = `=== ${explanation.title} ===\n\n`;
    explanation.sections.forEach((sec, idx) => {
      exportText += `\n[المحور ${idx + 1}: ${sec.heading}]\n`;
      exportText += `النص الأصلي: ${sec.originalSnippet}\n`;
      exportText += `الترجمة: ${sec.translation}\n`;
      exportText += `الشرح: ${sec.explanation}\n`;
      exportText += `الأمثلة: ${sec.examples.join('، ')}\n`;
    });
    exportText += `\n[العلاقات المفاهيمية]:\n${explanation.conceptRelations}\n`;
    ExportManager.exportTextFile(exportText, 'Lecture_Explanation.txt');
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-4xl mx-auto animate-fadeIn">
      
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-amber-600" />
            <span>اشرح لي المحاضرة والملزمة الطبية</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            تفكيك المحاضرة إلى محاور رئيسية، ترجمة دقيقة، شرح سريري واضح، وأسئلة مراجعة
          </p>
        </div>

        {explanation && (
          <button
            onClick={handleExportExplanation}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-colors self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير الشرح TXT</span>
          </button>
        )}
      </div>

      {/* Input Form */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-6 shadow-xs">
        <label className="block text-xs font-bold text-slate-500 mb-2">
          ألصق نص المحاضرة أو الملزمة بالإنجليزية:
        </label>
        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          rows={5}
          placeholder="ألصق محتوى المحاضرة هنا..."
          className="w-full p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-sans outline-none focus:border-amber-500 leading-relaxed mb-3"
        />

        {/* Clinical Depth & Specialty Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3 text-[11px]">
          <select
            value={aiPrefs.explanationDepth}
            onChange={(e) => aiSettingsService.setPreferences({ explanationDepth: e.target.value as ExplanationDepth })}
            aria-label="مستوى الشرح الطبي"
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-amber-500"
          >
            <option value="academic_detailed">مستوى: شرح أكاديمي معمق</option>
            <option value="clinical_concise">مستوى: ملخص سريري سريع</option>
          </select>

          <select
            value={aiPrefs.specialtyFocus}
            onChange={(e) => aiSettingsService.setPreferences({ specialtyFocus: e.target.value as SpecialtyFocus })}
            aria-label="التخصص الطبي للشرح"
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-amber-500"
          >
            <option value="general">تخصص: طب عام شامل</option>
            <option value="anatomy">تخصص: تشريح وفسيولوجيا</option>
            <option value="nursing">تخصص: تمريض وعناية</option>
            <option value="pharmacology">تخصص: أدوية وصيدلة</option>
            <option value="embryology">تخصص: أجنة وأنسجة</option>
            <option value="pathology">تخصص: علم الأمراض</option>
            <option value="internal">تخصص: باطنة سريرية</option>
          </select>

          <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
            <span>تحليل الجذور اللاتينية</span>
            <input
              type="checkbox"
              checked={aiPrefs.showLatinRoots}
              onChange={(e) => aiSettingsService.setPreferences({ showLatinRoots: e.target.checked })}
              className="w-4 h-4 accent-amber-600 rounded"
            />
          </label>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            {connectivity === 'offline' ? 'الشرح عبر القاموس والجذور اللاتينية المحلية' : 'شرح متقدم بواسطة الذكاء الاصطناعي'}
          </span>
          <button
            onClick={handleExplain}
            disabled={loading || !inputText.trim()}
            className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md transition-colors flex items-center gap-2"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>ابدأ الشرح والتفكيك</span>
          </button>
        </div>
      </div>

      {/* Explanation Results */}
      {explanation && (
        <div className="space-y-4">
          
          {/* Main Title Banner */}
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/40 rounded-2xl p-4 border border-amber-200 dark:border-amber-900 shadow-xs">
            <h3 className="text-base font-bold text-amber-900 dark:text-amber-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-600" />
              <span>{explanation.title}</span>
            </h3>
          </div>

          {/* Section Breakdown Accordion */}
          <div className="space-y-3">
            {explanation.sections.map((sec, idx) => {
              const isExpanded = expandedSectionId === sec.id;
              return (
                <div
                  key={sec.id || idx}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs"
                >
                  <button
                    onClick={() => setExpandedSectionId(isExpanded ? null : sec.id)}
                    className="w-full text-right p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                        {sec.heading}
                      </span>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="p-4 pt-0 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {/* Original text */}
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl text-xs text-slate-600 dark:text-slate-300 font-sans leading-relaxed">
                        <span className="font-bold text-slate-400 block mb-1">النص الأصلي (English):</span>
                        {sec.originalSnippet}
                      </div>

                      {/* Arabic translation */}
                      <div className="p-3 bg-blue-50/60 dark:bg-blue-950/30 rounded-xl text-xs text-blue-900 dark:text-blue-100 leading-relaxed font-medium">
                        <span className="font-bold text-blue-600 dark:text-blue-400 block mb-1">الترجمة الطبية المعتمدة:</span>
                        {sec.translation}
                      </div>

                      {/* Clinical explanation */}
                      <div className="p-3 bg-amber-50/60 dark:bg-amber-950/30 rounded-xl text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                        <span className="font-bold text-amber-700 dark:text-amber-300 block mb-1 flex items-center gap-1.5">
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>الشرح الطبي والسريري:</span>
                        </span>
                        {sec.explanation}
                      </div>

                      {/* Examples */}
                      {sec.examples && sec.examples.length > 0 && (
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-bold text-slate-500 block mb-1">أمثلة وتطبيقات سريرية:</span>
                          <ul className="list-disc list-inside space-y-1">
                            {sec.examples.map((ex, i) => (
                              <li key={i}>{ex}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Concept Relations */}
          {explanation.conceptRelations && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>الترابط والعلاقات بين مفاهيم المحاضرة:</span>
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {explanation.conceptRelations}
              </p>
            </div>
          )}

          {/* Review Questions / MCQs */}
          {explanation.reviewQuestions && explanation.reviewQuestions.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-blue-600" />
                  <span>أسئلة تدريبية لمراجعة المحاضرة (Interactive Quiz):</span>
                </h4>
                <button
                  onClick={() => setShowQuizResults(!showQuizResults)}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700"
                >
                  {showQuizResults ? 'إخفاء الإجابات' : 'عرض الحلول والشرح'}
                </button>
              </div>

              <div className="space-y-4">
                {explanation.reviewQuestions.map((q, qIdx) => (
                  <div key={q.id || qIdx} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                    <div className="font-bold text-slate-800 dark:text-slate-100 mb-2.5">
                      س{qIdx + 1}: {q.question}
                    </div>

                    <div className="space-y-1.5">
                      {q.options.map((opt, oIdx) => {
                        const isSelected = userAnswers[q.id] === opt;
                        const isCorrect = q.correctAnswer === opt;
                        return (
                          <button
                            key={oIdx}
                            onClick={() => setUserAnswers(prev => ({ ...prev, [q.id]: opt }))}
                            className={`w-full text-right p-2.5 rounded-lg border transition-all ${
                              showQuizResults
                                ? isCorrect
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-500 font-bold text-emerald-900 dark:text-emerald-200'
                                  : isSelected
                                  ? 'bg-rose-100 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200'
                                  : 'border-slate-200 dark:border-slate-700 opacity-60'
                                : isSelected
                                ? 'bg-blue-50 dark:bg-blue-950 border-blue-500 font-bold text-blue-800 dark:text-blue-200'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {showQuizResults && q.explanation && (
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-emerald-600">الشرح: </span>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

    </div>
  );
};
