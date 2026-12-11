import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Send,
  Paperclip,
  Image as ImageIcon,
  FileText,
  Plus,
  History,
  Trash2,
  X,
  Sparkles,
  Languages,
  BookOpen,
  HelpCircle,
  Loader2,
  AlertCircle
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import { AppConnectivityMode } from '../types';
import {
  aiSettingsService,
  ALL_AI_MODELS,
  AIModelId,
  ProvidersStatus
} from '../core/ai/AISettingsService';
import { aiProviderManager } from '../core/ai/AIProviderManager';
import {
  aiChatStorage,
  AIChatMessage,
  AIChatSession,
  ChatAttachment
} from '../core/storage/AIChatStorage';
import { medicalTranslationEngine } from '../core/translation/MedicalTranslationEngine';
import { localTranslationEngine } from '../core/translation/LocalTranslationEngine';
import { InterlinearWordView, InterlinearWordToken } from '../components/InterlinearWordView';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

interface AIChatScreenProps {
  connectivity: AppConnectivityMode;
  sourceScreenContext?: string;
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

const createNewSession = (model: AIModelId): AIChatSession => ({
  id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  title: 'محادثة طبية جديدة',
  model,
  messages: [],
  createdAt: Date.now(),
  updatedAt: Date.now()
});

export const AIChatScreen: React.FC<AIChatScreenProps> = ({
  connectivity,
  sourceScreenContext = 'home',
  onNavigateTo
}) => {
  const [selectedModel, setSelectedModel] = useState<AIModelId>(() => aiSettingsService.getModel());
  const [providersStatus, setProvidersStatus] = useState<ProvidersStatus>(() => aiSettingsService.getProvidersStatus());
  const [sessions, setSessions] = useState<AIChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<AIChatSession>(() =>
    createNewSession(aiSettingsService.getModel())
  );
  const [showHistoryDrawer, setShowHistoryDrawer] = useState<boolean>(false);

  const [inputText, setInputText] = useState<string>('');
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isParsingAttachment, setIsParsingAttachment] = useState<boolean>(false);
  const [interlinearPreviewMessageId, setInterlinearPreviewMessageId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    aiSettingsService.checkServerAvailability().then(() => {
      setProvidersStatus(aiSettingsService.getProvidersStatus());
    });
    const unsub = aiSettingsService.subscribe((cfg) => {
      setProvidersStatus(cfg.providersStatus);
    });

    aiChatStorage.getSessions().then((loaded) => {
      setSessions(loaded);
      if (loaded.length > 0 && loaded[0].messages.length > 0) {
        setActiveSession(loaded[0]);
        setSelectedModel(loaded[0].model || aiSettingsService.getModel());
      }
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession.messages.length, isSending]);

  const handleModelChange = (model: AIModelId) => {
    setSelectedModel(model);
    aiSettingsService.setModel(model);
    setActiveSession((prev) => ({ ...prev, model }));
  };

  const handleStartNewChat = () => {
    const fresh = createNewSession(selectedModel);
    setActiveSession(fresh);
    setPendingAttachments([]);
    setShowHistoryDrawer(false);
  };

  const handleDeleteSession = async (sessionId: string) => {
    await aiChatStorage.deleteSession(sessionId);
    const updated = sessions.filter((s) => s.id !== sessionId);
    setSessions(updated);
    if (activeSession.id === sessionId) {
      setActiveSession(updated[0] || createNewSession(selectedModel));
    }
  };

  const extractPdfText = async (arrayBuffer: ArrayBuffer): Promise<string> => {
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer.slice(0) });
    const pdf = await loadingTask.promise;
    const maxPagesToRead = Math.min(pdf.numPages, 20);
    const parts: string[] = [];
    for (let p = 1; p <= maxPagesToRead; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const pageStr = tc.items
        .map((it: any) => (typeof it?.str === 'string' ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (pageStr) {
        parts.push(`[صفحة ${p}]: ${pageStr}`);
      }
      page.cleanup?.();
      if (parts.join('\n').length > 22000) break;
    }
    await (pdf as any).destroy?.();
    return parts.join('\n\n').slice(0, 24000);
  };

  const handleAttachFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsParsingAttachment(true);
    try {
      const added: ChatAttachment[] = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const lower = file.name.toLowerCase();
        const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower);
        const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
        const isDocx = lower.endsWith('.docx');

        if (isImage) {
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => resolve('');
            reader.readAsDataURL(file);
          });
          if (dataUrl) {
            added.push({
              id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              mimeType: file.type || 'image/jpeg',
              kind: 'image',
              sizeBytes: file.size,
              previewUrl: dataUrl,
              base64: dataUrl
            });
          }
        } else if (isPdf) {
          const buf = await file.arrayBuffer();
          let extractedText = '';
          try {
            extractedText = await extractPdfText(buf);
          } catch (err) {
            console.warn('PDF text parse warning:', err);
          }
          let base64: string | undefined;
          if (file.size <= 5_500_000) {
            base64 = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => resolve('');
              reader.readAsDataURL(file);
            });
          }
          added.push({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType: 'application/pdf',
            kind: 'document',
            sizeBytes: file.size,
            base64,
            extractedText: extractedText || 'ملف PDF مرفق (يحتوي على صفحات مصورة أو نصوص).'
          });
        } else if (isDocx) {
          const buf = await file.arrayBuffer();
          const res = await mammoth.extractRawText({ arrayBuffer: buf });
          added.push({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            kind: 'document',
            sizeBytes: file.size,
            extractedText: (res.value || '').slice(0, 24000)
          });
        } else {
          const text = await file.text();
          added.push({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType: file.type || 'text/plain',
            kind: 'document',
            sizeBytes: file.size,
            extractedText: text.slice(0, 24000)
          });
        }
      }
      setPendingAttachments((prev) => [...prev, ...added].slice(0, 4));
    } finally {
      setIsParsingAttachment(false);
    }
  };

  const buildInterlinearTokensFromText = (text: string): Array<{ english: string; arabic: string }> | undefined => {
    const englishChunks = text.match(/[A-Za-z][A-Za-z0-9'\-]{0,35}(?:\s+[A-Za-z][A-Za-z0-9'\-]{0,35}){1,45}/g);
    if (!englishChunks || englishChunks.length === 0) return undefined;
    const longest = englishChunks.sort((a, b) => b.length - a.length)[0];
    if (!longest || longest.split(/\s+/).length < 2) return undefined;
    const tokens = medicalTranslationEngine.tokenizeSentence(longest, 0);
    if (tokens.length === 0) return undefined;
    return tokens.map((t) => ({ english: t.english, arabic: t.arabic }));
  };

  const generateOfflineSpecializedReply = async (userPrompt: string, atts: ChatAttachment[]): Promise<{
    replyText: string;
    interlinearTokens?: Array<{ english: string; arabic: string }>;
  }> => {
    const combinedSource = [userPrompt, ...atts.map((a) => a.extractedText || '')]
      .filter(Boolean)
      .join('\n')
      .trim();

    const lower = combinedSource.toLowerCase();
    // Check if asking about app buttons/screens
    if (
      lower.includes('زر') ||
      lower.includes('شاش') ||
      lower.includes('تطبيق') ||
      lower.includes('pdf') ||
      lower.includes('كاميرا') ||
      lower.includes('500')
    ) {
      return {
        replyText:
          'دليل أزرار وشاشات المترجم الطبي الذكي:\n' +
          '• «تحويل وترجمة ملازم PDF والمستندات»: يقبل ملفات PDF حتى 500 صفحة تلقائياً على دفعات من 15 صفحة مع حفظ فوري في IndexedDB وإمكانية الإيقاف المؤقت والاستئناف وتصدير PDF مترجم باللون الأحمر.\n' +
          '• «ماسح OCR الطبي والكاميرا الحية»: اضغط «تشغيل كاميرا الهاتف» ثم فعّل «البث الحي المستمر (AR Live)» لظهور الترجمة الحمراء مباشرة فوق الكاميرا مع خيار «تجميد الإطار».\n' +
          '• «اشرح لي المحاضرة» و«الإعدادات»: اختر عمق الشرح (ملخص سريري أو شرح أكاديمي معمق)، التخصص الطبي، وتفعيل تحليل الجذور اللاتينية.'
      };
    }

    const englishMatches = combinedSource.match(/[A-Za-z][A-Za-z0-9\s,;:\-\/'().]{4,}/g);
    if (englishMatches && englishMatches.length > 0) {
      const sample = englishMatches.join(' ').slice(0, 700);
      const breakdown = await localTranslationEngine.getWordByWordBreakdown({
        text: sample,
        connectivity: 'offline'
      });
      const tokens = breakdown.words.map((w) => ({ english: w.english, arabic: w.arabic }));
      return {
        replyText:
          `[استجابة المحرك الطبي المحلي - معجم حتّي]\n` +
          `• الترجمة السلسة: ${breakdown.fullTranslation}\n` +
          `• الشرح الطبي: ${breakdown.explanation}\n\n` +
          `تظهر بالأسفل الترجمة التعليمية كلمة بكلمة باللون الأحمر (#FF0000) دون تغيير الأصل.`,
        interlinearTokens: tokens
      };
    }

    return {
      replyText:
        'أنا مساعد «المترجم الطبي الذكي» المتخصص حصرياً في:\n' +
        '1) الترجمة التعليمية كلمة بكلمة باللون الأحمر أسفل الإنجليزية واللاتينية.\n' +
        '2) الشرح الطبي الأكاديمي للمحاضرات والملازم والمصطلحات.\n' +
        '3) الإرشاد حول أزرار وشاشات التطبيق.\n' +
        'ألصق جملة أو ارفع صورة/ملف وسأترجمها وأشرحها لك فوراً.'
    };
  };

  const persistActiveSession = async (updatedSession: AIChatSession) => {
    setActiveSession(updatedSession);
    setSessions((prev) => {
      const others = prev.filter((s) => s.id !== updatedSession.id);
      return [updatedSession, ...others];
    });
    await aiChatStorage.saveSession(updatedSession);
  };

  const handleSendMessage = async (overrideText?: string) => {
    const rawText = (typeof overrideText === 'string' ? overrideText : inputText).trim();
    if (!rawText && pendingAttachments.length === 0) return;

    const currentAttachments = [...pendingAttachments];
    const messageInterlinear = buildInterlinearTokensFromText(
      [rawText, ...currentAttachments.map((a) => a.extractedText || '')].join('\n')
    );

    const userMsg: AIChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: rawText || 'ترجم واشرح المرفقات كلمة بكلمة طبياً.',
      timestamp: Date.now(),
      attachments: currentAttachments,
      interlinearTokens: messageInterlinear
    };

    const nextTitle =
      activeSession.messages.length === 0 && rawText
        ? rawText.slice(0, 42) + (rawText.length > 42 ? '...' : '')
        : activeSession.title;

    const sessionWithUser: AIChatSession = {
      ...activeSession,
      title: nextTitle,
      model: selectedModel,
      messages: [...activeSession.messages, userMsg],
      updatedAt: Date.now()
    };

    setInputText('');
    setPendingAttachments([]);
    await persistActiveSession(sessionWithUser);
    setIsSending(true);

    try {
      const shouldUseOffline =
        connectivity === 'offline' ||
        aiSettingsService.getConfig().preferOffline ||
        (typeof navigator !== 'undefined' && !navigator.onLine);

      let assistantMsg: AIChatMessage;

      if (shouldUseOffline) {
        const offlineRes = await generateOfflineSpecializedReply(userMsg.text, currentAttachments);
        assistantMsg = {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          text: offlineRes.replyText,
          timestamp: Date.now(),
          modelUsed: 'المحرك الطبي المحلي (أوفلاين)',
          interlinearTokens: offlineRes.interlinearTokens
        };
      } else {
        const { ok, json: data } = await aiProviderManager.executeAIChat({
          model: selectedModel,
          currentScreen: sourceScreenContext,
          translationPrefs: aiSettingsService.getPreferences(),
          messages: sessionWithUser.messages.map((m) => ({
            role: m.role,
            text: m.text
          })),
          attachments: currentAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            dataBase64: a.base64,
            extractedText: a.extractedText
          }))
        });

        if (ok && data.success && data.reply) {
          const replyTokens = buildInterlinearTokensFromText(data.reply) || messageInterlinear;
          assistantMsg = {
            id: `msg-a-${Date.now()}`,
            role: 'assistant',
            text: data.reply,
            timestamp: Date.now(),
            modelUsed: data.model || selectedModel,
            interlinearTokens: replyTokens
          };
        } else {
          const offlineFallback = await generateOfflineSpecializedReply(userMsg.text, currentAttachments);
          assistantMsg = {
            id: `msg-a-${Date.now()}`,
            role: 'assistant',
            text: `${data.error || 'تعذر الاتصال بالنموذج السحابي حالياً.'}\n\n${offlineFallback.replyText}`,
            timestamp: Date.now(),
            modelUsed: `${selectedModel} ➔ بديل محلي`,
            interlinearTokens: offlineFallback.interlinearTokens,
            isError: Boolean(data.needsServerKey || data.isQuotaExceeded || data.isDailyLimitReached)
          };
        }
      }

      const finalSession: AIChatSession = {
        ...sessionWithUser,
        messages: [...sessionWithUser.messages, assistantMsg],
        updatedAt: Date.now()
      };
      await persistActiveSession(finalSession);
    } catch {
      const offlineFallback = await generateOfflineSpecializedReply(userMsg.text, currentAttachments);
      const errMsg: AIChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: `تعذر الوصول إلى الخادم الوسيط، تم استخدام المحرك الطبي المحلي:\n\n${offlineFallback.replyText}`,
        timestamp: Date.now(),
        modelUsed: 'المحرك الطبي المحلي',
        interlinearTokens: offlineFallback.interlinearTokens
      };
      await persistActiveSession({
        ...sessionWithUser,
        messages: [...sessionWithUser.messages, errMsg],
        updatedAt: Date.now()
      });
    } finally {
      setIsSending(false);
    }
  };

  const toInterlinearViewTokens = (tokens: Array<{ english: string; arabic: string }>): InterlinearWordToken[] =>
    tokens.map((t) => ({ english: t.english, arabic: t.arabic }));

  return (
    <div className="pb-24 pt-3 px-3 sm:px-6 max-w-4xl mx-auto animate-fadeIn flex flex-col min-h-[calc(100vh-8.5rem)]" dir="rtl">
      {/* Top Chat Header & Model Switcher */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs mb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                مساعد المترجم الطبي الذكي (AI Chat)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                مخصص حصرياً للترجمة كلمة بكلمة، الشرح الطبي، ومساعدة أزرار التطبيق
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowHistoryDrawer((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5"
            >
              <History className="w-3.5 h-3.5" />
              <span>السجل ({sessions.length})</span>
            </button>
            <button
              type="button"
              onClick={handleStartNewChat}
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>جديدة</span>
            </button>
          </div>
        </div>

        {/* Provider / Model Selector Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <label htmlFor="ai-chat-model-select" className="font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              النموذج النشط:
            </label>
            <select
              id="ai-chat-model-select"
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value as AIModelId)}
              className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
            >
              <optgroup label="Google Gemini">
                {ALL_AI_MODELS.filter((m) => m.provider === 'gemini').map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.labelAr} {providersStatus.gemini.configured ? '✓' : '(غير مفعّل)'}
                  </option>
                ))}
              </optgroup>
              <optgroup label="OpenAI ChatGPT (اختياري)">
                {ALL_AI_MODELS.filter((m) => m.provider === 'openai').map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.labelAr} {providersStatus.openai.configured ? '✓' : '(اختياري)'}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTo('settings')}
            className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            إعدادات عمق الشرح والتخصص ←
          </button>
        </div>

        {!providersStatus.gemini.configured && !providersStatus.openai.configured && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 leading-relaxed">
            <span>
              يعمل المساعد حالياً عبر المحرك الطبي المحلي دون إنترنت. لتفعيل الردود السحابية اختيارياً، أضف مفتاح Gemini أو OpenAI في{' '}
              <strong>الإعدادات &gt; Secrets</strong> بالخادم.
            </span>
            <button
              type="button"
              onClick={() => onNavigateTo('settings')}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] whitespace-nowrap"
            >
              فتح الإعدادات
            </button>
          </div>
        )}
      </div>

      {/* Saved Sessions Drawer */}
      {showHistoryDrawer && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-3 shadow-xs space-y-2 animate-fadeIn">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              المحادثات المحفوظة في IndexedDB ({sessions.length})
            </span>
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(false)}
              className="p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-400">لا توجد محادثات سابقة محفوظة بعد.</p>
          ) : (
            <div className="max-h-44 overflow-y-auto space-y-1.5">
              {sessions.map((sess) => (
                <div
                  key={sess.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${
                    sess.id === activeSession.id
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSession(sess);
                      setSelectedModel(sess.model || aiSettingsService.getModel());
                      setShowHistoryDrawer(false);
                    }}
                    className="flex-1 text-right truncate font-bold text-slate-800 dark:text-slate-100"
                  >
                    {sess.title}
                    <span className="block text-[10px] font-normal text-slate-400">
                      {sess.messages.length} رسالة • {sess.model}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(sess.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                    title="حذف المحادثة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages Viewport */}
      <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 mb-3 overflow-y-auto space-y-4 min-h-[320px] max-h-[58vh]">
        {activeSession.messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="max-w-md space-y-1">
              <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                مرحباً بك في الدردشة الطبية التخصصية
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                أرفق صوراً طبية أو ملفات PDF / Word أو اكتب نصاً بالإنجليزية أو اللاتينية للترجمة التعليمية كلمة بكلمة وشرح المحاضرات، أو اسألني عن أي زر في التطبيق.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full max-w-2xl text-xs">
              <button
                type="button"
                onClick={() =>
                  handleSendMessage(
                    'ترجم هذه الجملة كلمة بكلمة مع كل حروف الجر والأفعال المساعدة: The heart pumps oxygenated blood through the aorta to the systemic circulation.'
                  )
                }
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-slate-200 dark:border-slate-700 text-right font-bold text-slate-700 dark:text-slate-200 flex items-start gap-2"
              >
                <Languages className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>ترجمة طبية كلمة بكلمة بالأحمر</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleSendMessage(
                    'اشرح الجذور اللاتينية والمعنى السريري لمصطلحات: Pericarditis, Cardiomegaly, Bradycardia, Hepatomegaly.'
                  )
                }
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-slate-200 dark:border-slate-700 text-right font-bold text-slate-700 dark:text-slate-200 flex items-start gap-2"
              >
                <BookOpen className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>تفكيك الجذور اللاتينية والشرح الطبي</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleSendMessage(
                    'كيف أترجم ملزمة PDF كبيرة حتى 500 صفحة وأشغل الترجمة الحية عبر الكاميرا في هذا التطبيق؟'
                  )
                }
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200 dark:border-slate-700 text-right font-bold text-slate-700 dark:text-slate-200 flex items-start gap-2"
              >
                <HelpCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>شرح أزرار التطبيق والـ 500 صفحة</span>
              </button>
            </div>
          </div>
        ) : (
          activeSession.messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-start' : 'items-end'} space-y-1.5`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[85%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed space-y-2 ${
                    isUser
                      ? 'bg-blue-600 text-white rounded-tr-sm'
                      : 'bg-slate-50 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-tl-sm'
                  }`}
                >
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pb-1">
                      {msg.attachments.map((att) => (
                        <div
                          key={att.id}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            isUser ? 'bg-white/15 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {att.kind === 'image' ? <ImageIcon className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                          <span className="truncate max-w-[160px]">{att.name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.isError && (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>تنبيه الخادم — تفعيل البديل الطبي المحلي</span>
                    </div>
                  )}

                  <div className="whitespace-pre-wrap">{msg.text}</div>

                  {msg.interlinearTokens && msg.interlinearTokens.length > 0 && !isUser && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setInterlinearPreviewMessageId((cur) => (cur === msg.id ? null : msg.id))
                        }
                        className="text-[11px] font-extrabold text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
                      >
                        <Languages className="w-3.5 h-3.5" />
                        <span>
                          {interlinearPreviewMessageId === msg.id
                            ? 'إخفاء العرض التعليمي كلمة بكلمة بالأحمر'
                            : `عرض الترجمة التعليمية كلمة بكلمة باللون الأحمر (${msg.interlinearTokens.length} كلمة)`}
                        </span>
                      </button>
                      {(interlinearPreviewMessageId === msg.id || msg.interlinearTokens.length <= 28) && (
                        <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <InterlinearWordView
                            tokens={toInterlinearViewTokens(msg.interlinearTokens)}
                            showToolbar={true}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {!isUser && msg.modelUsed && (
                    <div className="text-[10px] text-slate-400 pt-1 flex items-center justify-between gap-2">
                      <span>النموذج: {msg.modelUsed}</span>
                      <span>{new Date(msg.timestamp).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-end justify-end">
            <div className="bg-slate-100 dark:bg-slate-800 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>جاري التحليل والترجمة الطبية...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Composer Box with Image & Document Upload */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
        {pendingAttachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              >
                {att.previewUrl ? (
                  <img src={att.previewUrl} alt={att.name} className="w-6 h-6 rounded object-cover" />
                ) : (
                  <FileText className="w-4 h-4 text-blue-600" />
                )}
                <span className="font-bold text-slate-700 dark:text-slate-200 max-w-[140px] truncate">
                  {att.name}
                </span>
                <button
                  type="button"
                  onClick={() => setPendingAttachments((prev) => prev.filter((p) => p.id !== att.id))}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleAttachFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,.csv,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              handleAttachFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            disabled={isParsingAttachment}
            title="إرفاق صورة طبية"
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isParsingAttachment}
            title="إرفاق ملف PDF أو Word أو نص"
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            rows={2}
            placeholder={
              isParsingAttachment
                ? 'جاري قراءة الملف المرفق...'
                : 'اكتب نصاً للترجمة كلمة بكلمة، أو اسأل عن شرح طبي أو أزرار التطبيق...'
            }
            className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-blue-500 resize-none"
          />

          <button
            type="button"
            onClick={() => handleSendMessage()}
            disabled={isSending || isParsingAttachment || (!inputText.trim() && pendingAttachments.length === 0)}
            className="px-4 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 shadow-sm"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">إرسال</span>
          </button>
        </div>
      </div>
    </div>
  );
};
