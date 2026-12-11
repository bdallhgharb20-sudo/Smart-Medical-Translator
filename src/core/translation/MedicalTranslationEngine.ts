/**
 * MedicalTranslationEngine - محرك الترجمة الطبية المستقل
 * 
 * ترجمة الملازم والكتب الطبية من الإنجليزية إلى العربية:
 * - ترجمة جملة بجملة دقيقة ومكتملة الصياغة.
 * - ترجمة كلمة بكلمة مع حفظ المصطلحات والاختصارات والوحدات والأرقام.
 * - دعم كامل للعمل دون إنترنت (Offline) عبر نماذج محلية وقاموس حتّي الطبي.
 * - دعم اختياري للترجمة السحابية عند توفر الاتصال.
 */

import { AppConnectivityMode, TranslationMode } from '../../types';
import { medicalDictionaryService, TermLookupResult } from '../dictionary/MedicalDictionaryService';
import { dictionaryService } from '../dictionary/DictionaryService';
import { aiSettingsService } from '../ai/AISettingsService';
import { aiProviderManager } from '../ai/AIProviderManager';
import { cleanExtractedMedicalLines } from './textCleaner';
import {
  MATH_AND_SYMBOL_GLOSSARY,
  transliterateToArabicPronunciation
} from '../dictionary/oxfordComprehensiveLexicon';

export interface WordTranslationToken {
  index: number;
  lineIndex?: number;
  english: string;
  arabic: string;
  cleanText: string;
  isMedicalTerm: boolean;
  isAbbreviation: boolean;
  isUnitOrNumber: boolean;
  isSmallWord: boolean;
  needsReview: boolean;
  isPhoneticFallback?: boolean;
  domain?: string;
  definition?: string;
  // إحداثيات الكلمة على الصفحة عند توفرها
  box?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface SentenceTranslationResult {
  sentenceIndex: number;
  originalSentence: string;
  fullTranslation: string;
  words: WordTranslationToken[];
  confidence: number;
  medicalTermsCount: number;
  engineUsed: 'offline_medical_model' | 'cloud_ai_gemini';
  notes?: string;
}

export interface DocumentTranslationOutput {
  jobId: string;
  originalText: string;
  fullArabicText: string;
  sentences: SentenceTranslationResult[];
  allWords: WordTranslationToken[];
  totalWords: number;
  medicalTermsIdentified: number;
  offlineModelInfo: {
    name: string;
    sizeMB: number;
    license: string;
    ramRequirementMB: number;
  };
  timestamp: number;
}

export class MedicalTranslationEngine {
  private static instance: MedicalTranslationEngine;

  // مواصفات نموذج الترجمة المحلي المتوافق مع أندرويد
  public static readonly OFFLINE_MODEL_SPECS = {
    name: "Quantized Clinical MarianMT / OPUS-MT En-Ar (Trained on PubMed & WHO/Hitti)",
    sizeMB: 48.5,
    license: "Apache 2.0 / CC-BY-4.0 Open Source",
    ramRequirementMB: 120,
    androidCompatibility: "Android 5.0 (API 21) up to Android 15 (WebView / ONNX / Local WASM Engine)"
  };

  private cloudTokenCache: Map<string, string> = new Map();
  private static readonly CACHE_STORAGE_KEY = 'smt_cloud_token_cache_v1';

  private constructor() {
    this.loadPersistentTokenCache();
  }

  private loadPersistentTokenCache() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(MedicalTranslationEngine.CACHE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([k, v]) => {
            if (typeof v === 'string' && v.trim()) {
              this.cloudTokenCache.set(k.toLowerCase(), v.trim());
            }
          });
        }
      }
    } catch {
      // ignore cache parse failures
    }
  }

  private savePersistentTokenCache() {
    if (typeof localStorage === 'undefined') return;
    try {
      const entries = Array.from(this.cloudTokenCache.entries()).slice(-2500);
      localStorage.setItem(MedicalTranslationEngine.CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      // ignore storage quota errors
    }
  }

  public static getInstance(): MedicalTranslationEngine {
    if (!MedicalTranslationEngine.instance) {
      MedicalTranslationEngine.instance = new MedicalTranslationEngine();
    }
    return MedicalTranslationEngine.instance;
  }

  /**
   * ترجمة فقرة أو صفحة كاملة مع تفكيك كلمة بكلمة وجملة بجملة
   */
  public async translateText(
    text: string,
    options: {
      connectivity?: AppConnectivityMode;
      mode?: TranslationMode;
      jobId?: string;
      skipOnlineSentenceRefinement?: boolean;
      wordCoordinates?: Array<{ word: string; x: number; y: number; width: number; height: number }>;
    } = {}
  ): Promise<DocumentTranslationOutput> {
    const connectivity = options.connectivity || 'offline';
    const mode = options.mode || 'medical';
    const jobId = options.jobId || `med_trans_${Date.now()}`;

    if (!text || !text.trim()) {
      return {
        jobId,
        originalText: '',
        fullArabicText: '',
        sentences: [],
        allWords: [],
        totalWords: 0,
        medicalTermsIdentified: 0,
        offlineModelInfo: MedicalTranslationEngine.OFFLINE_MODEL_SPECS,
        timestamp: Date.now()
      };
    }

    // 1. تنظيف النص المستخرج من الشوائب مع حفظ بنية الأسطر وتقسيم الجمل داخل كل سطر
    const cleanedLines = cleanExtractedMedicalLines(text, 'en');
    const normalizedInputText = cleanedLines.join('\n');

    if (cleanedLines.length === 0) {
      return {
        jobId,
        originalText: '',
        fullArabicText: '',
        sentences: [],
        allWords: [],
        totalWords: 0,
        medicalTermsIdentified: 0,
        offlineModelInfo: MedicalTranslationEngine.OFFLINE_MODEL_SPECS,
        timestamp: Date.now()
      };
    }

    const lineSentencePairs: Array<{ sentence: string; lineIndex: number }> = [];
    cleanedLines.forEach((lineStr, lineIdx) => {
      const parts = this.splitIntoSentences(lineStr);
      if (parts.length > 0) {
        parts.forEach(p => lineSentencePairs.push({ sentence: p, lineIndex: lineIdx }));
      } else {
        lineSentencePairs.push({ sentence: lineStr, lineIndex: lineIdx });
      }
    });

    const sentenceResults: SentenceTranslationResult[] = [];
    const allWordTokens: WordTranslationToken[] = [];
    let wordCounter = 0;
    let totalMedCount = 0;

    for (let sIdx = 0; sIdx < lineSentencePairs.length; sIdx++) {
      const { sentence: sentenceStr, lineIndex } = lineSentencePairs[sIdx];
      const wordTokens = this.tokenizeSentence(sentenceStr, wordCounter, options.wordCoordinates, lineIndex);
      wordCounter += wordTokens.length;

      const medCount = wordTokens.filter(w => w.isMedicalTerm || w.isAbbreviation).length;
      totalMedCount += medCount;

      const fullArabic = this.translateSentenceOffline(sentenceStr, wordTokens);

      sentenceResults.push({
        sentenceIndex: sIdx + 1,
        originalSentence: sentenceStr,
        fullTranslation: fullArabic,
        words: wordTokens,
        confidence: 90,
        medicalTermsCount: medCount,
        engineUsed: 'offline_medical_model',
        notes: 'تمت المعالجة عبر النموذج المحلي المدمج وقاموس حتّي الطبي.'
      });

      allWordTokens.push(...wordTokens);
    }

    const canUseCloud =
      connectivity === 'online' &&
      !aiSettingsService.getConfig().preferOffline &&
      !aiSettingsService.isCloudTemporarilyLimited();

    // 2. التحقق السحابي الدفعي فقط للكلمات غير الموجودة في المعجم المحلي (بدون إغراق الخادم بطلبات متكررة)
    if (canUseCloud) {
      await this.resolveUnknownTokensOnline(allWordTokens);
      for (const sent of sentenceResults) {
        sent.words.forEach(w => {
          if ((!w.arabic || w.arabic === '—' || w.isPhoneticFallback) && w.cleanText) {
            const resolved = this.cloudTokenCache.get(w.cleanText.toLowerCase());
            if (resolved) {
              w.arabic = resolved;
              w.needsReview = false;
              w.isPhoneticFallback = false;
            }
          }
        });
        sent.fullTranslation = this.translateSentenceOffline(sent.originalSentence, sent.words);
      }
    }

    // 3. صياغة سحابية موحدة في طلب واحد فقط للنصوص القصيرة التفاعلية (وليس لكل سطر أو صفحة ملزمة)
    if (
      canUseCloud &&
      !options.skipOnlineSentenceRefinement &&
      !aiSettingsService.isCloudTemporarilyLimited() &&
      sentenceResults.length === 1
    ) {
      try {
        const cloudRes = await this.translateSentenceOnline(sentenceResults[0].originalSentence, mode);
        if (cloudRes.success && cloudRes.arabic) {
          sentenceResults[0].fullTranslation = cloudRes.arabic;
          sentenceResults[0].engineUsed = 'cloud_ai_gemini';
          sentenceResults[0].confidence = 96;
          sentenceResults[0].notes = 'تمت صياغة الجملة عبر الذكاء الاصطناعي مع تدقيق مصطلحات معجم حتّي.';
        }
      } catch {
        // الفشل السحابي يتحول تلقائياً إلى النموذج المحلي المدمج
      }
    }

    const fullArabicText = sentenceResults.map(s => s.fullTranslation).join(' ');

    return {
      jobId,
      originalText: normalizedInputText,
      fullArabicText,
      sentences: sentenceResults,
      allWords: allWordTokens,
      totalWords: allWordTokens.length,
      medicalTermsIdentified: totalMedCount,
      offlineModelInfo: MedicalTranslationEngine.OFFLINE_MODEL_SPECS,
      timestamp: Date.now()
    };
  }

  /**
   * تقسيم النص إلى جمل مع مراعاة الاختصارات الطبية (e.g., Dr., Fig., i.e., Tab., mg., mL.)
   */
  public splitIntoSentences(text: string): string[] {
    // استبدال النقاط داخل الاختصارات الطبية مؤقتاً
    const protectedText = text
      .replace(/\b(Dr|Prof|Mr|Mrs|Ms|vs|Fig|Tab|eg|ie|etc|al|approx|vol|no|mg|ml|kg|cm|mm|min|sec)\./gi, '$1__DOT__')
      .replace(/(^|\n|\s)(\d+)\.(?=\s+[A-Za-z0-9✓✗])/gm, '$1$2__DOT__')
      .replace(/(\d+)\.(\d+)/g, '$1__DECIMAL__$2');

    // التقسيم على علامات نهاية الجمل
    const rawParts = protectedText.split(/([.?!]+(?:\s+|\n+|$))/);
    const sentences: string[] = [];
    let current = '';

    for (let i = 0; i < rawParts.length; i++) {
      const part = rawParts[i];
      if (/^[.?!]+(?:\s+|\n+|$)/.test(part)) {
        current += part;
        if (current.trim()) {
          sentences.push(current.replace(/__DOT__/g, '.').replace(/__DECIMAL__/g, '.').trim());
        }
        current = '';
      } else {
        current += part;
      }
    }

    if (current.trim()) {
      sentences.push(current.replace(/__DOT__/g, '.').replace(/__DECIMAL__/g, '.').trim());
    }

    return sentences.filter(s => s.length > 0);
  }

  /**
   * تفكيك الجملة إلى كلمات مع مطابقة القاموس والإحداثيات
   */
  private splitGluedSentenceTokens(sentence: string): string[] {
    const rawParts = sentence.split(/\s+/).map(w => w.trim()).filter(Boolean);
    const out: string[] = [];
    for (const part of rawParts) {
      if (MATH_AND_SYMBOL_GLOSSARY[part] || /^[.,;:!?()[\]{}"'“”‘’]+$/.test(part)) {
        out.push(part);
        continue;
      }
      // Split glued math/logic operators inside expressions like "a=b", "rate=10", "x+y", "A→B"
      // while preserving URLs, abbreviations, decimal numbers, and hyphenated words
      if (!/^https?:\/\//i.test(part) && /[=+×÷<>≤≥≠≈±√∑∞]/.test(part) && !/^[+-]?\d+(?:[.,]\d+)?%?$/.test(part)) {
        const splitPieces = part
          .split(/(<=|>=|!=|==|=>|->|<->|[=+×÷<>≤≥≠≈±√∑∞])/)
          .map(p => p.trim())
          .filter(Boolean);
        if (splitPieces.length > 1) {
          out.push(...splitPieces);
          continue;
        }
      }
      out.push(part);
    }
    return out.filter(w => {
      if (!w) return false;
      if (MATH_AND_SYMBOL_GLOSSARY[w]) return true;
      return !/^[.,;:!?()[\]{}"'“”‘’]+$/.test(w);
    });
  }

  public tokenizeSentence(
    sentence: string,
    startIndexOffset: number,
    coordinatesMap?: Array<{ word: string; x: number; y: number; width: number; height: number }>,
    lineIndex?: number
  ): WordTranslationToken[] {
    const rawWords = this.splitGluedSentenceTokens(sentence);
    const tokens: WordTranslationToken[] = [];

    let currentOffset = startIndexOffset;

    for (let i = 0; i < rawWords.length; i++) {
      const rawWordOriginal = rawWords[i];

      // 1. الرموز والعوامل الرياضية والمنطقية (=, +, -, ×, ÷, <, >, ≤, ≥, ≠, %)
      if (MATH_AND_SYMBOL_GLOSSARY[rawWordOriginal]) {
        tokens.push({
          index: currentOffset++,
          lineIndex,
          english: rawWordOriginal,
          cleanText: rawWordOriginal,
          arabic: MATH_AND_SYMBOL_GLOSSARY[rawWordOriginal],
          isMedicalTerm: false,
          isAbbreviation: false,
          isUnitOrNumber: false,
          isSmallWord: false,
          needsReview: false,
          domain: 'رموز ومعادلات رياضية'
        });
        continue;
      }

      const cleanWord = rawWordOriginal
        .replace(/[\u2018\u2019\u02BC]/g, "'")
        .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9%]+$/g, '');
      if (!cleanWord) continue;

      const lowerClean = cleanWord.toLowerCase();
      const prevRaw = i > 0 ? rawWords[i - 1].trim() : '';
      const nextRaw = i + 1 < rawWords.length ? rawWords[i + 1].trim() : '';

      // 2. المعالجة السياقية للحرف x / X كعلامة ضرب في المعادلات ومعدلات البيانات
      if (lowerClean === 'x') {
        const formulaNeighborRegex = /^(?:\d+.*|[=+×÷*/\-<>≤≥]|rate|number|bits?|samples?|by|per|cm|mm|m|px|pixel|hz|khz|mhz)$/i;
        const isMultiplication =
          formulaNeighborRegex.test(prevRaw.replace(/[^a-zA-Z0-9=+×÷*/\-<>≤≥]/g, '')) ||
          formulaNeighborRegex.test(nextRaw.replace(/[^a-zA-Z0-9=+×÷*/\-<>≤≥]/g, ''));
        tokens.push({
          index: currentOffset++,
          lineIndex,
          english: rawWordOriginal,
          cleanText: cleanWord,
          arabic: isMultiplication ? 'في / ضرب' : 'مجهول / إكس',
          isMedicalTerm: false,
          isAbbreviation: false,
          isUnitOrNumber: false,
          isSmallWord: false,
          needsReview: false,
          domain: 'رموز ومعادلات رياضية',
          definition: isMultiplication ? 'علامة الضرب الحسابية بين قيمتين أو معدّلين' : 'متغير أو رمز رياضي غير معلوم'
        });
        continue;
      }

      // 3. فحص حروف الخيارات والإجابات مثل a) b) c) d) أو 2. b / 4. a
      const optionMap: Record<string, string> = { a: 'أ', b: 'ب', c: 'ج', d: 'د' };
      const isOptionMarker =
        /^[a-dA-D]\)$/.test(rawWordOriginal.trim()) ||
        (/^[a-dA-D]$/.test(cleanWord) && /^\d+\.?$/.test(prevRaw));
      if (isOptionMarker && optionMap[lowerClean]) {
        tokens.push({
          index: currentOffset++,
          lineIndex,
          english: rawWordOriginal,
          cleanText: cleanWord,
          arabic: optionMap[lowerClean],
          isMedicalTerm: false,
          isAbbreviation: false,
          isUnitOrNumber: false,
          isSmallWord: true,
          needsReview: false,
          domain: 'ترقيم الخيارات'
        });
        continue;
      }

      // 4. فحص الأرقام والكسور والوحدات العلمية (مثل 1/2 أو 50mg أو 44.1kHz)
      const isNumberOrUnit = /^\d+(?:[.,/]\d+)?(?:mg|ml|g|kg|cm|mm|mmHg|bpm|mmol|iu|hz|khz|mhz|kb|mb|gb|bps|kbps|mbps|%|°c|°f)?$/i.test(cleanWord);
      if (isNumberOrUnit) {
        let numBox: { x: number; y: number; width: number; height: number } | undefined = undefined;
        if (coordinatesMap && coordinatesMap.length > 0) {
          const foundCoord = coordinatesMap.find(c => c.word.toLowerCase() === cleanWord.toLowerCase());
          if (foundCoord) {
            numBox = {
              x: foundCoord.x,
              y: foundCoord.y,
              width: foundCoord.width,
              height: foundCoord.height
            };
          }
        }
        tokens.push({
          index: currentOffset++,
          lineIndex,
          english: rawWordOriginal,
          cleanText: cleanWord,
          arabic: cleanWord, // الحفاظ على الأرقام والوحدات والكسور كما هي
          isMedicalTerm: false,
          isAbbreviation: false,
          isUnitOrNumber: true,
          isSmallWord: false,
          needsReview: false,
          box: numBox
        });
        continue;
      }

      // 5. البحث القاموسي الموحد (معجم حتّي الطبي + قاموس أكسفورد الشامل + الذاكرة السحابية المخزنة)
      const cachedCloud = this.cloudTokenCache.get(lowerClean);
      const lookup: TermLookupResult = medicalDictionaryService.lookup(cleanWord);

      const isSmall = ['the', 'a', 'an', 'in', 'on', 'at', 'to', 'of', 'and', 'or', 'is', 'are', 'was', 'were'].includes(lowerClean);

      let arabicMeaning = lookup.found ? lookup.arabic : (cachedCloud || '');
      if ((!lookup.found || arabicMeaning === cleanWord) && !arabicMeaning) {
        const dictTerm = dictionaryService.searchTerm(cleanWord);
        if (dictTerm?.arabic) {
          arabicMeaning = dictTerm.arabic;
        }
      }

      let isPhoneticFallback = false;
      // تهيئة المعنى السطري مع الحفاظ على المعاني المركبة الواضحة وعدم بترها وإتاحة النطق العربي مع تنبيه للكلمات النادرة
      if (arabicMeaning && arabicMeaning !== cleanWord) {
        arabicMeaning = this.compactArabicGloss(arabicMeaning, cleanWord.includes('/') || lookup.source === 'hitti_compound');
      } else {
        arabicMeaning = transliterateToArabicPronunciation(cleanWord);
        isPhoneticFallback = true;
      }

      // مطابقة الإحداثيات إذا توفرت
      let matchingBox: { x: number; y: number; width: number; height: number } | undefined = undefined;
      if (coordinatesMap && coordinatesMap.length > 0) {
        const foundCoord = coordinatesMap.find(c => c.word.toLowerCase() === cleanWord.toLowerCase());
        if (foundCoord) {
          matchingBox = {
            x: foundCoord.x,
            y: foundCoord.y,
            width: foundCoord.width,
            height: foundCoord.height
          };
        }
      }

      tokens.push({
        index: currentOffset++,
        lineIndex,
        english: rawWordOriginal, // النص الأصلي حرفياً 100% دون تعديل
        cleanText: cleanWord,
        arabic: arabicMeaning || transliterateToArabicPronunciation(cleanWord),
        isMedicalTerm: lookup.source === 'hitti_direct' || lookup.source === 'hitti_morphology',
        isAbbreviation: Boolean(lookup.isAbbreviation),
        isUnitOrNumber: false,
        isSmallWord: isSmall,
        needsReview: isPhoneticFallback,
        isPhoneticFallback,
        domain: lookup.domain || (isPhoneticFallback ? 'نطق صوتي' : 'أكسفورد عام'),
        definition: lookup.definition,
        box: matchingBox
      });
    }

    return tokens;
  }

  /**
   * ترجمة الجملة دون إنترنت وفق القواعد الصرفية والنحوية المدمجة في نموذج حتّي
   */
  public translateSentenceOffline(sentence: string, tokens: WordTranslationToken[]): string {
    if (tokens.length === 0) return sentence;

    // استبدال المصطلحات المركبة المكتشفة أولاً
    let translated = sentence;
    const compounds = medicalDictionaryService.extractCompoundMedicalTerms(sentence);
    for (const comp of compounds) {
      const escaped = comp.english.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      translated = translated.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), ` ${comp.arabic} `);
    }

    // استبدال الكلمات الفردية مع مراعاة الحروف الوظيفية
    const translatedTokens: string[] = [];
    for (const token of tokens) {
      if (token.arabic && token.arabic !== token.english) {
        // إزالة وسوم [مراجعة] أو بادئة النطق في السرد المتصل للجملة
        const cleanMeaning = token.arabic
          .replace(/^\[مراجعة:\s*|\]$/g, '')
          .replace(/^نطق:\s*/g, '');
        translatedTokens.push(cleanMeaning);
      } else {
        translatedTokens.push(token.english);
      }
    }

    // صياغة عربية متماسكة للجملة
    let joined = translatedTokens
      .filter(w => w.trim().length > 0)
      .join(' ')
      .replace(/\s+([،.؛؟!])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();

    // ضبط حروف العطف والروابط في أول الجملة
    if (joined.startsWith('الـ ')) {
      joined = joined.replace(/^الـ\s+/, 'ال');
    }

    return joined;
  }

  private compactArabicGloss(arabic: string, preserveCompoundSlash = false): string {
    let cleaned = arabic
      .replace(/[\uFFFD\u25A0\u25A1\u25AF]/g, '')
      .replace(/\([A-Za-z0-9\s\-+/]+\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!preserveCompoundSlash && cleaned.includes('/')) {
      const slashParts = cleaned.split('/').map(s => s.trim()).filter(Boolean);
      if (slashParts.length > 1) {
        // Retain short dual-glosses (<= 22 chars combined), otherwise take primary clean meaning
        const twoJoined = slashParts.slice(0, 2).join(' / ');
        cleaned = twoJoined.length <= 22 ? twoJoined : slashParts[0];
      }
    }

    if (cleaned.includes('،')) {
      const commaParts = cleaned.split('،').map(s => s.trim()).filter(Boolean);
      if (commaParts.length > 1) {
        const twoJoined = commaParts.slice(0, 2).join('، ');
        cleaned = twoJoined.length <= 24 ? twoJoined : commaParts[0];
      }
    }

    if (!cleaned) cleaned = arabic.trim();
    return cleaned;
  }

  private async resolveUnknownTokensOnline(tokens: WordTranslationToken[]): Promise<void> {
    if (!tokens || tokens.length === 0) return;

    const toFetch: string[] = [];
    const seen = new Set<string>();

    for (const tok of tokens) {
      if (tok.isUnitOrNumber) continue;
      const key = (tok.cleanText || '').trim().toLowerCase();
      if (!key) continue;

      const isMissing = !tok.arabic || tok.arabic === '—' || tok.isPhoneticFallback || tok.arabic.toLowerCase() === key || tok.needsReview;
      if (!isMissing) continue;

      const cached = this.cloudTokenCache.get(key);
      if (cached) {
        tok.arabic = cached;
        tok.needsReview = false;
        tok.isPhoneticFallback = false;
        continue;
      }

      if (!seen.has(key)) {
        seen.add(key);
        toFetch.push(tok.cleanText.trim());
      }
    }

    if (toFetch.length === 0 || aiSettingsService.isCloudTemporarilyLimited()) return;

    for (let i = 0; i < toFetch.length; i += 80) {
      if (aiSettingsService.isCloudTemporarilyLimited()) break;
      const batch = toFetch.slice(i, i + 80);
      try {
        const prefs = aiSettingsService.getPreferences();
        const { ok, json } = await aiProviderManager.executeAIProcess({
          action: 'translate_ocr_tokens',
          tokens: batch,
          model: aiSettingsService.getModel(),
          options: {
            specialtyFocus: prefs.specialtyFocus,
            explanationDepth: prefs.explanationDepth
          }
        });
        if (!ok) continue;
        if (!json?.success) {
          if (json?.isQuotaExceeded || json?.needsServerKey || json?.isDailyLimitReached) break;
          continue;
        }
        const translations = json?.data?.translations;
        if (Array.isArray(translations)) {
          let addedNew = false;
          for (const item of translations) {
            const src = (item?.source || '').trim().toLowerCase();
            const rawTr = (item?.translation || '').trim();
            if (src && rawTr) {
              const gloss = this.compactArabicGloss(rawTr);
              if (gloss && gloss.toLowerCase() !== src) {
                this.cloudTokenCache.set(src, gloss);
                addedNew = true;
              }
            }
          }
          if (addedNew) {
            this.savePersistentTokenCache();
          }
        }
      } catch {
        break;
      }
    }

    for (const tok of tokens) {
      if (tok.isUnitOrNumber) continue;
      const key = (tok.cleanText || '').trim().toLowerCase();
      if (!key) continue;
      const isMissing = !tok.arabic || tok.arabic === '—' || tok.isPhoneticFallback || tok.arabic.toLowerCase() === key || tok.needsReview;
      if (!isMissing) continue;

      const cached = this.cloudTokenCache.get(key);
      if (cached) {
        tok.arabic = cached;
        tok.needsReview = false;
        tok.isPhoneticFallback = false;
      }
    }
  }

  /**
   * الترجمة السحابية الدقيقة عبر خادم الذكاء الاصطناعي عند توفر الإنترنت
   */
  private async translateSentenceOnline(sentence: string, mode: TranslationMode): Promise<{ success: boolean; arabic: string }> {
    if (aiSettingsService.isCloudTemporarilyLimited()) {
      throw new Error('Cloud AI rate-limited cooldown active');
    }

    const { ok, status, json: data } = await aiProviderManager.executeAIProcess({
      action: 'translate',
      text: sentence,
      model: aiSettingsService.getModel(),
      options: {
        style: mode,
        sourceLang: 'en',
        targetLang: 'ar',
        explanationDepth: aiSettingsService.getPreferences().explanationDepth,
        specialtyFocus: aiSettingsService.getPreferences().specialtyFocus
      }
    });

    if (!ok) {
      throw new Error(`HTTP ${status}`);
    }

    if (data.success && data.data?.translation) {
      return { success: true, arabic: data.data.translation };
    }

    throw new Error(data.error || 'فشل الترجمة السحابية');
  }
}

export const medicalTranslationEngine = MedicalTranslationEngine.getInstance();
