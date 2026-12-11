import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Layers,
  FileCheck,
  CheckCircle2,
  HelpCircle,
  Download,
  BookOpen,
  ArrowRightLeft
} from 'lucide-react';
import { AppConnectivityMode, LectureSummary } from '../types';
import { translationEngine } from '../core/translation/TranslationEngine';
import { ExportManager } from '../core/export/ExportManager';

interface SummarizerScreenProps {
  connectivity: AppConnectivityMode;
  initialText?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

export const SummarizerScreen: React.FC<SummarizerScreenProps> = ({
  connectivity,
  initialText,
  onNavigateTo
}) => {
  const [inputText, setInputText] = useState<string>(
    initialText ||
      `Pharmacokinetics of Oral Medications:
Bioavailability is the fraction of an administered drug that reaches the systemic circulation in unchanged form. When a medication is given orally, it must pass through the gastrointestinal tract and the liver via the portal circulation before entering the systemic bloodstream. This pre-systemic metabolism is termed the first-pass effect.

In contrast, intravenous (IV) injection delivers 100% bioavailability immediately because it bypasses absorption and first-pass elimination. Drugs with high first-pass hepatic extraction require substantially larger oral doses compared to their intravenous doses to achieve the same therapeutic serum concentration.`
  );
  const [summaryType, setSummaryType] = useState<
    'very_short' | 'medium' | 'detailed' | 'pre_exam' | 'definitions' | 'questions'
  >('pre_exam');
  const [loading, setLoading] = useState<boolean>(false);
  const [summary, setSummary] = useState<LectureSummary | null>(null);

  useEffect(() => {
    if (initialText && initialText.trim()) {
      setInputText(initialText);
    }
  }, [initialText]);

  const handleSummarize = async () => {
    if (!inputText.trim()) return;
    setLoading(true);
    try {
      const res = await translationEngine.summarizeLecture({
        text: inputText,
        summaryType,
        connectivity
      });
      setSummary(res);
    } finally {
      setLoading(false);
    }
  };

  const handleExportSummary = () => {
    if (!summary) return;
    let txt = `=== ملخص المحاضرة الطبية (${summaryType}) ===\n\n`;
    txt += `الخلاصة المكثفة:\n${summary.executiveSummary}\n\n`;
    txt += `أهم النقاط:\n`;
    summary.bulletPoints.forEach((b, i) => {
      txt += `${i + 1}. ${b.point}\n`;
    });
    txt += `\nالتعريفات الأساسية:\n`;
    summary.keyDefinitions.forEach(d => {
      txt += `• ${d.term}: ${d.definition}\n`;
    });
    if (summary.examQuestions) {
      txt += `\nالأسئلة المتوقعة:\n`;
      summary.examQuestions.forEach(q => (txt += `? ${q}\n`));
    }
    ExportManager.exportTextFile(txt, 'Medical_Summary.txt');
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-4xl mx-auto animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-600" />
            <span>لخّص لي الملزمة والمحاضرة (Smart Summarizer)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            توليد ملخصات مكثفة للمراجعة قبل الامتحان، استخراج المقارنات، والتعريفات، والأسئلة المتوقعة
          </p>
        </div>

        {summary && (
          <button
            onClick={handleExportSummary}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-colors self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير الملخص TXT</span>
          </button>
        )}
      </div>

      {/* Input Form */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-6 shadow-xs">
        <label className="block text-xs font-bold text-slate-500 mb-2">ألصق نص الملزمة المطلوب تلخيصها:</label>
        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          rows={5}
          placeholder="ألصق محتوى المحاضرة هنا..."
          className="w-full p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-sans outline-none focus:border-teal-500 leading-relaxed mb-4"
        />

        {/* Summary Mode Selector */}
        <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
          اختر نوع ونمط التلخيص المطلوب:
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
          {[
            { id: 'pre_exam', label: 'ملخص سريع قبل الامتحان' },
            { id: 'very_short', label: 'تلخيص موجز جداً' },
            { id: 'medium', label: 'تلخيص متوسط وشامل' },
            { id: 'detailed', label: 'تلخيص تفصيلي مع أمثلة' },
            { id: 'definitions', label: 'أهم التعريفات والمصطلحات' },
            { id: 'questions', label: 'الأسئلة الامتحانية المتوقعة' }
          ].map(opt => (
            <button
              key={opt.id}
              onClick={() => setSummaryType(opt.id as any)}
              className={`p-2 rounded-xl text-xs font-bold border transition-all text-center ${
                summaryType === opt.id
                  ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          onClick={handleSummarize}
          disabled={loading || !inputText.trim()}
          className="w-full py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2"
        >
          {loading ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <FileCheck className="w-4 h-4" />
          )}
          <span>توليد التلخيص الطبي الذكي</span>
        </button>
      </div>

      {/* Summary Results Display */}
      {summary && (
        <div className="space-y-4">
          
          {/* Executive Summary */}
          <div className="bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-950/40 dark:to-emerald-950/40 rounded-2xl p-5 border border-teal-200 dark:border-teal-900 shadow-xs">
            <h3 className="text-xs font-bold text-teal-800 dark:text-teal-200 mb-1">
              الخلاصة التنفيذية للملزمة:
            </h3>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
              {summary.executiveSummary}
            </p>
          </div>

          {/* Bullet Points */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-teal-600" />
              <span>أهم النقاط المستخلصة (مقرونة بالسياق الأصلي):</span>
            </h3>
            <div className="space-y-3">
              {summary.bulletPoints.map((b, idx) => (
                <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                  <div className="font-bold text-slate-800 dark:text-slate-100 mb-1 leading-relaxed">
                    • {b.point}
                  </div>
                  {b.sourceParagraph && (
                    <div className="text-[11px] text-slate-400 mt-1 pt-1 border-t border-slate-200 dark:border-slate-700 font-sans">
                      <span className="font-semibold text-slate-500">من النص: </span>
                      {b.sourceParagraph}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Comparisons */}
          {summary.comparisons && summary.comparisons.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-1.5">
                <ArrowRightLeft className="w-4 h-4 text-blue-600" />
                <span>مقارنات محورية للمذاكرة السريعة:</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {summary.comparisons.map((c, i) => (
                  <div key={i} className="p-3 bg-blue-50/50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900 text-xs">
                    <div className="font-bold text-blue-700 dark:text-blue-300 mb-1">
                      {c.conceptA} مقابل {c.conceptB}
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {c.comparison}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Key Definitions */}
          {summary.keyDefinitions && summary.keyDefinitions.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-purple-600" />
                <span>أهم التعريفات الواردة بالملزمة:</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {summary.keyDefinitions.map((d, i) => (
                  <div key={i} className="p-3 bg-purple-50/40 dark:bg-purple-950/30 rounded-xl border border-purple-200 dark:border-purple-800 text-xs">
                    <div className="font-bold text-purple-700 dark:text-purple-300 mb-1">{d.term}</div>
                    <div className="text-slate-600 dark:text-slate-300 leading-relaxed">{d.definition}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Exam Questions */}
          {summary.examQuestions && summary.examQuestions.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-amber-600" />
                <span>الأسئلة الامتحانية المتوقعة للتدرب عليها:</span>
              </h3>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                {summary.examQuestions.map((q, i) => (
                  <li key={i} className="p-2.5 bg-amber-50/40 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900 font-medium">
                    {i + 1}. {q}
                  </li>
                ))}
              </ul>
            </div>
          )}

        </div>
      )}

    </div>
  );
};
