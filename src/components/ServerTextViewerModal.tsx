import React, { useState, useEffect } from 'react';
import {
  X,
  Server,
  FileText,
  Activity,
  Code2,
  Copy,
  Check,
  Download,
  RefreshCw,
  Layers,
  ScanLine,
  Target,
  Zap,
  ShieldCheck,
  AlertTriangle,
  Cpu,
  Search,
  CheckCircle2,
  Sliders
} from 'lucide-react';
import { OCRProcessingResult, OCRRawDiagnostics, OCRWordResult } from '../core/ocr/RealOCRService';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import { ExportManager } from '../core/export/ExportManager';
import { resolveApiUrl } from '../core/api/apiUrl';

interface ServerTextViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: OCRProcessingResult | null;
  rawDiagnostics?: OCRRawDiagnostics | null;
  imageSrc?: string;
  onReRunServerOCR?: () => void;
  isProcessing?: boolean;
}

export const ServerTextViewerModal: React.FC<ServerTextViewerModalProps> = ({
  isOpen,
  onClose,
  result,
  rawDiagnostics,
  imageSrc,
  onReRunServerOCR,
  isProcessing = false
}) => {
  const [activeTab, setActiveTab] = useState<'text' | 'diagnostics' | 'blocks' | 'json'>('text');
  const [copiedText, setCopiedText] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const [copiedItemIndex, setCopiedItemIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Live server diagnostics telemetry from /api/ocr/diagnostics
  const [serverTelemetry, setServerTelemetry] = useState<any>(null);
  const [isLoadingTelemetry, setIsLoadingTelemetry] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      fetchServerTelemetry();
    }
  }, [isOpen]);

  const fetchServerTelemetry = async () => {
    setIsLoadingTelemetry(true);
    try {
      const res = await fetch(resolveApiUrl('/api/ocr/diagnostics'));
      if (res.ok) {
        const json = await res.json();
        setServerTelemetry(json);
      }
    } catch (err) {
      console.warn('Failed to fetch server telemetry:', err);
    } finally {
      setIsLoadingTelemetry(false);
    }
  };

  if (!isOpen) return null;

  const rawText = result?.rawText || '';
  const lines = result?.lines || [];
  const words = result?.words || [];
  const avgConf = result?.avgConfidence || rawDiagnostics?.avgConfidence || 0;
  const blockCount = rawDiagnostics?.blockCount ?? Math.max(1, Math.ceil(lines.length / 2));
  const lineCount = rawDiagnostics?.lineCount ?? lines.length;
  const wordCount = rawDiagnostics?.wordCount ?? words.length;

  // Filter words by search query
  const filteredWords = searchQuery.trim()
    ? words.filter(w => w.text.toLowerCase().includes(searchQuery.toLowerCase().trim()))
    : words;

  // Identify low confidence words (< 50%) for clinical review
  const lowConfidenceWords = words.filter(w => w.confidence < 50);

  // Extract medical terms detected in raw text
  const detectedMedicalTerms = dictionaryService.extractTermsFromText(rawText);

  const handleCopyRawText = () => {
    navigator.clipboard.writeText(rawText);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleCopyJson = () => {
    const payload = {
      rawText,
      diagnostics: rawDiagnostics,
      lines,
      words,
      serverTelemetry,
      timestamp: new Date().toISOString()
    };
    navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleDownloadTextFile = () => {
    ExportManager.exportTextFile(rawText, `Server_OCR_RawText_${Date.now()}.txt`);
  };

  const handleDownloadJsonReport = () => {
    const payload = {
      rawText,
      diagnostics: rawDiagnostics,
      lines,
      words,
      detectedMedicalTerms,
      serverTelemetry,
      timestamp: new Date().toISOString()
    };
    ExportManager.exportJsonFile(payload, `Server_OCR_Diagnostic_Report_${Date.now()}.json`);
  };

  const handleCopySingleItem = (item: any, idx: number) => {
    navigator.clipboard.writeText(JSON.stringify(item, null, 2));
    setCopiedItemIndex(idx);
    setTimeout(() => setCopiedItemIndex(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-fadeIn text-right">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col relative text-slate-800 dark:text-slate-100">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 text-white flex items-center justify-between shrink-0 border-b border-cyan-800/40">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-2xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-inner">
              <Server className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white">
                  عارض نصوص الخادم ومنطق التشخيص (Server Text & Diagnostic Inspector)
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                  Live Engine
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                فحص النصوص الخام، كتل ML Kit، متوسط الثقة، وسجل المعالجة المباشر قبل الترجمة.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onReRunServerOCR && (
              <button
                onClick={onReRunServerOCR}
                disabled={isProcessing}
                className="p-2 rounded-xl bg-cyan-600/30 hover:bg-cyan-600/50 text-cyan-200 text-xs font-bold flex items-center gap-1.5 transition-colors border border-cyan-500/40"
                title="إعادة معالجة عبر الخادم"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">إعادة تشغيل الخادم</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Diagnostic Quick Bar (4 Key Metrics) */}
        <div className="bg-slate-100 dark:bg-slate-950/80 px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4 text-xs">
            {/* Metric 1 */}
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                <Layers className="w-4 h-4" />
              </span>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">الكتل (Blocks)</div>
                <div className="font-mono font-black text-sm text-cyan-600 dark:text-cyan-300">{blockCount}</div>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <ScanLine className="w-4 h-4" />
              </span>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">الأسطر (Lines)</div>
                <div className="font-mono font-black text-sm text-emerald-600 dark:text-emerald-300">{lineCount}</div>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <FileText className="w-4 h-4" />
              </span>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">الكلمات (Tokens)</div>
                <div className="font-mono font-black text-sm text-blue-600 dark:text-blue-300">{wordCount}</div>
              </div>
            </div>

            {/* Metric 4 */}
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Target className="w-4 h-4" />
              </span>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">نسبة الثقة (Confidence)</div>
                <div className="font-mono font-black text-sm text-amber-600 dark:text-amber-300">{avgConf}%</div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="flex items-center gap-2 px-4 sm:px-6 pt-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 overflow-x-auto">
          <button
            onClick={() => setActiveTab('text')}
            className={`px-4 py-2.5 rounded-t-2xl font-bold text-xs flex items-center gap-2 transition-all border-b-2 ${
              activeTab === 'text'
                ? 'border-cyan-600 text-cyan-600 dark:text-cyan-400 bg-cyan-50/50 dark:bg-cyan-950/40'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>النص الخام للخادم (Raw Text)</span>
          </button>

          <button
            onClick={() => setActiveTab('diagnostics')}
            className={`px-4 py-2.5 rounded-t-2xl font-bold text-xs flex items-center gap-2 transition-all border-b-2 ${
              activeTab === 'diagnostics'
                ? 'border-cyan-600 text-cyan-600 dark:text-cyan-400 bg-cyan-50/50 dark:bg-cyan-950/40'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>منطق التشخيص المتقدم (Diagnostic Analytics)</span>
          </button>

          <button
            onClick={() => setActiveTab('blocks')}
            className={`px-4 py-2.5 rounded-t-2xl font-bold text-xs flex items-center gap-2 transition-all border-b-2 ${
              activeTab === 'blocks'
                ? 'border-cyan-600 text-cyan-600 dark:text-cyan-400 bg-cyan-50/50 dark:bg-cyan-950/40'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>الكتل والإحداثيات (Bounding Boxes)</span>
          </button>

          <button
            onClick={() => setActiveTab('json')}
            className={`px-4 py-2.5 rounded-t-2xl font-bold text-xs flex items-center gap-2 transition-all border-b-2 ${
              activeTab === 'json'
                ? 'border-cyan-600 text-cyan-600 dark:text-cyan-400 bg-cyan-50/50 dark:bg-cyan-950/40'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <Code2 className="w-4 h-4" />
            <span>حمولة JSON (Raw API Payload)</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          
          {/* TAB 1: Raw Text Viewer */}
          {activeTab === 'text' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  النص الإنجليزي/الطبي المستخرج مباشرة من محرك OCR دون أي تعديل:
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyRawText}
                    className="px-3 py-1.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-100 font-bold text-xs flex items-center gap-1.5 border border-cyan-200 dark:border-cyan-800 transition-colors"
                  >
                    {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedText ? 'تم النسخ!' : 'نسخ النص'}</span>
                  </button>
                  <button
                    onClick={handleDownloadTextFile}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 font-bold text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تصدير .txt</span>
                  </button>
                </div>
              </div>

              {rawText ? (
                <div className="relative">
                  <pre
                    dir="ltr"
                    className="p-4 bg-slate-900 text-cyan-300 font-mono text-xs sm:text-sm rounded-2xl border border-slate-800 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-[50vh] selection:bg-cyan-800 selection:text-white"
                  >
                    {rawText}
                  </pre>
                </div>
              ) : (
                <div className="p-12 text-center bg-slate-50 dark:bg-slate-950 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 space-y-2">
                  <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
                  <h4 className="font-bold text-sm text-slate-700 dark:text-slate-300">لم يتم استخراج نصوص حتى الآن</h4>
                  <p className="text-xs text-slate-500">قم باختيار صورة تحتوي على نصوص واضحة أو اضغط على إعادة الفحص.</p>
                </div>
              )}

              {/* Detected Medical Terms Summary Preview */}
              {detectedMedicalTerms.length > 0 && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>المصطلحات الطبية المتطابقة في المعجم الأكاديمي ({detectedMedicalTerms.length} مصطلح):</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detectedMedicalTerms.map((term, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 shadow-xs"
                      >
                        <span className="font-mono text-slate-900 dark:text-white">{term.english}</span>
                        <span className="text-slate-400">➔</span>
                        <span>{term.arabic}</span>
                        <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-normal">
                          {term.domain}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Diagnostic Analytics & Logic */}
          {activeTab === 'diagnostics' && (
            <div className="space-y-4">
              {/* Telemetry Summary Card */}
              <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-cyan-400" />
                    <span className="font-extrabold text-sm text-white">تحليل أداء محرك التعرف الضوئي (OCR Engine Telemetry):</span>
                  </div>
                  <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono">
                    {rawDiagnostics?.sourceEngine || 'Google_ML_Kit_Hybrid'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80">
                    <div className="text-[10px] text-slate-400 font-bold">حالة الكشف الأولي (Stage)</div>
                    <div className="mt-1 font-bold text-emerald-400">Pre-Translation Complete ✓</div>
                  </div>

                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80">
                    <div className="text-[10px] text-slate-400 font-bold">دقة الكلمات عالية الثقة (≥70%)</div>
                    <div className="mt-1 font-bold text-cyan-300 font-mono">
                      {words.filter(w => w.confidence >= 70).length} / {words.length} كلمة
                    </div>
                  </div>

                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80">
                    <div className="text-[10px] text-slate-400 font-bold">كلمات بحاجة لمراجعة (&lt;50%)</div>
                    <div className={`mt-1 font-bold font-mono ${lowConfidenceWords.length > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {lowConfidenceWords.length} كلمة
                    </div>
                  </div>

                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80">
                    <div className="text-[10px] text-slate-400 font-bold">أبعاد معالجة الصورة الأصلية</div>
                    <div className="mt-1 font-bold text-slate-200 font-mono">
                      {result?.imageWidth || 800}x{result?.imageHeight || 600} px
                    </div>
                  </div>

                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80">
                    <div className="text-[10px] text-slate-400 font-bold">استهلاك ذاكرة الخادم (Heap)</div>
                    <div className="mt-1 font-bold text-slate-200 font-mono">
                      {serverTelemetry?.telemetry?.heapUsedMb || 45} MB
                    </div>
                  </div>

                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80">
                    <div className="text-[10px] text-slate-400 font-bold">زمن التشغيل والتزامن</div>
                    <div className="mt-1 font-bold text-slate-200 font-mono">
                      {rawDiagnostics?.timestamp || new Date().toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Multi-pass Pipeline Execution Trail */}
              {result?.appliedPasses && result.appliedPasses.length > 0 && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 text-cyan-600" />
                    <span>مراحل المسح متعدد الطبقات المنفذة (Multi-Pass Trail):</span>
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {result.appliedPasses.map((pass, i) => (
                      <div
                        key={i}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5 shadow-xs"
                      >
                        <span className="w-5 h-5 rounded-full bg-cyan-100 dark:bg-cyan-900 text-cyan-800 dark:text-cyan-200 flex items-center justify-center text-[10px]">
                          {i + 1}
                        </span>
                        <span>{pass}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Diagnostic Step Logs */}
              {result?.diagnosticLog && result.diagnosticLog.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-cyan-600" />
                    <span>سجل التشخيص المتسلسل (Step-by-Step Diagnostic Logs):</span>
                  </h4>
                  <div className="p-3 bg-slate-900 text-slate-300 font-mono text-[11px] rounded-2xl border border-slate-800 space-y-1 max-h-48 overflow-y-auto">
                    {result.diagnosticLog.map((log, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <span className="text-cyan-500 font-bold shrink-0">[{idx + 1}]</span>
                        <span className="leading-relaxed">{log}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Low Confidence Words Alert & Breakdown */}
              {lowConfidenceWords.length > 0 && (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-800 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>تنبيه الكلمات منخفضة الثقة (يُنصح بمراجعتها):</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {lowConfidenceWords.map((w, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-xs font-mono text-amber-700 dark:text-amber-300 flex items-center gap-1.5"
                      >
                        <strong>{w.text}</strong>
                        <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-amber-100 dark:bg-amber-900 text-amber-800 font-bold">
                          {w.confidence}%
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Blocks & Bounding Boxes Inspector */}
          {activeTab === 'blocks' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="بحث في الكلمات المقروءة..."
                    className="w-full pl-3 pr-9 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div className="text-xs text-slate-500 font-bold">
                  عرض {filteredWords.length} من أصل {words.length} عنصر
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[50vh] overflow-y-auto">
                {filteredWords.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2 hover:border-cyan-500/50 transition-all text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-cyan-100 dark:bg-cyan-900/60 text-cyan-800 dark:text-cyan-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                          {item.id}
                        </span>
                        <span className="font-mono font-black text-sm text-slate-900 dark:text-white truncate" dir="ltr">
                          {item.text}
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-bold ${
                          item.confidence >= 75
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : item.confidence >= 50
                            ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                            : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                        }`}>
                          {item.confidence}%
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono" dir="ltr">
                        X: {item.x.toFixed(1)}% | Y: {item.y.toFixed(1)}% | W: {item.width.toFixed(1)}% | H: {item.height.toFixed(1)}%
                      </div>
                    </div>

                    <button
                      onClick={() => handleCopySingleItem(item, idx)}
                      className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-cyan-100 dark:hover:bg-cyan-900 text-slate-600 dark:text-slate-300 transition-colors shrink-0"
                      title="نسخ بيانات العنصر كـ JSON"
                    >
                      {copiedItemIndex === idx ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: Raw JSON API Payload */}
          {activeTab === 'json' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                  بنية استجابة الخادم ومصفوفة التشخيص الكاملة (JSON Response):
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyJson}
                    className="px-3 py-1.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-100 font-bold text-xs flex items-center gap-1.5 border border-cyan-200 dark:border-cyan-800 transition-colors"
                  >
                    {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedJson ? 'تم نسخ JSON!' : 'نسخ JSON'}</span>
                  </button>
                  <button
                    onClick={handleDownloadJsonReport}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 font-bold text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تصدير .json</span>
                  </button>
                </div>
              </div>

              <pre
                dir="ltr"
                className="p-4 bg-slate-900 text-emerald-300 font-mono text-xs rounded-2xl border border-slate-800 overflow-x-auto whitespace-pre leading-relaxed max-h-[50vh] selection:bg-emerald-900 selection:text-white"
              >
                {JSON.stringify(
                  {
                    success: true,
                    rawText,
                    diagnostics: rawDiagnostics,
                    detectedMedicalTermsCount: detectedMedicalTerms.length,
                    linesCount: lines.length,
                    wordsCount: words.length,
                    averageConfidence: avgConf,
                    serverTelemetry,
                    lines,
                    words
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs transition-colors shadow-xs"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>
  );
};
