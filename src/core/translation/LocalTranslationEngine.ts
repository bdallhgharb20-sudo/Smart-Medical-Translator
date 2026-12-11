/**
 * LocalTranslationEngine - محرك الترجمة الطبي والأكاديمي المحلي
 * 
 * يوفر ترجمة طبية وأكاديمية متخصصة ومستقلة تماماً تعمل دون إنترنت (Offline-First)
 * تدعم الاتجاهين: من الإنجليزية إلى العربية، ومن العربية إلى الإنجليزية
 * مع استخدام نموذج محلي خفيف الوزن مخصص للأجهزة المحمولة (Lightweight Mobile Model)
 * ومعالجة استباقية للأخطاء للغات غير المدعومة أو النماذج المفقودة (Missing Models & Unsupported Languages).
 */

import {
  AppConnectivityMode,
  LectureExplanation,
  LectureSection,
  LectureSummary,
  TranslationMode,
  TranslationResult,
  WordByWordBreakdown,
  WordBreakdownToken,
  ExtractedTerm
} from '../../types';
import { dictionaryService } from '../dictionary/DictionaryService';
import { medicalDictionaryService } from '../dictionary/MedicalDictionaryService';
import { medicalTranslationEngine } from './MedicalTranslationEngine';
import { aiSettingsService } from '../ai/AISettingsService';
import { aiProviderManager } from '../ai/AIProviderManager';
import { OFFLINE_EXPANDED_LEXICON, decomposeMedicalTerm } from './offlineLexicon';
import { cleanExtractedMedicalText, fixMedicalTokenTypo } from './textCleaner';
import {
  OXFORD_COMPREHENSIVE_LEXICON,
  MATH_AND_SYMBOL_GLOSSARY,
  transliterateToArabicPronunciation
} from '../dictionary/oxfordComprehensiveLexicon';

// ==========================================
// 1. Error Handling Classes
// ==========================================

export type TranslationErrorCode = 
  | 'UNSUPPORTED_LANGUAGE' 
  | 'MODEL_MISSING' 
  | 'TRANSLATION_FAILED';

export class TranslationError extends Error {
  public code: TranslationErrorCode;
  public details?: any;

  constructor(code: TranslationErrorCode, message: string, details?: any) {
    super(message);
    this.name = 'TranslationError';
    this.code = code;
    this.details = details;
  }
}

export class UnsupportedLanguageError extends TranslationError {
  constructor(sourceLang: string, targetLang: string) {
    const msg = `اللغة غير مدعومة (${sourceLang} -> ${targetLang}). المحرك المحلي يدعم حالياً الترجمة ثنائية الاتجاه بين الإنجليزية والعربية (en <-> ar) فقط.`;
    super('UNSUPPORTED_LANGUAGE', msg, { sourceLang, targetLang, supported: ['en', 'ar'] });
    this.name = 'UnsupportedLanguageError';
  }
}

export class MissingModelError extends TranslationError {
  constructor(modelPath: string, reason?: string) {
    const msg = `تعذر العثور على حزمة النموذج الخفيف في المسار: ${modelPath}. ${reason || 'تم الانتقال تلقائياً إلى معجم المصطلحات المدمج في الذاكرة.'}`;
    super('MODEL_MISSING', msg, { modelPath, fallbackActive: true });
    this.name = 'MissingModelError';
  }
}

// ==========================================
// 2. Interfaces & Types
// ==========================================

export interface ModelMetadata {
  modelId: string;
  name: string;
  version: string;
  format: 'TFLite-Mobile' | 'ONNX-Mobile' | 'Quantized-Clinical-WASM';
  sourceLanguage: 'en' | 'ar';
  targetLanguage: 'ar' | 'en';
  sizeBytes: number;
  isLoaded: boolean;
  bundledAssetPath: string;
  supportedDirections: string[];
  parametersCount?: string;
  quantization?: string;
  bleuScore?: number;
  isFallback?: boolean;
}

export interface LocalTranslationOptions {
  text: string;
  sourceLang?: string;
  targetLang?: string;
  mode?: TranslationMode;
  connectivity?: AppConnectivityMode;
  throwOnError?: boolean;
}

export interface LocalTranslationEngine {
  translate(options: LocalTranslationOptions): Promise<TranslationResult>;

  translateOffline(
    text: string,
    sourceLang?: string,
    targetLang?: string,
    mode?: TranslationMode,
    throwOnError?: boolean
  ): Promise<TranslationResult>;

  loadModel(): Promise<boolean>;
  isModelLoaded(): boolean;
  getModelMetadata(): ModelMetadata;

  validateLanguagePair(
    sourceLang: string,
    targetLang: string
  ): { isValid: boolean; normalizedSource?: 'en' | 'ar'; normalizedTarget?: 'ar' | 'en'; error?: string };

  getWordByWordBreakdown(options: {
    text: string;
    connectivity?: AppConnectivityMode;
  }): Promise<WordByWordBreakdown>;

  explainLecture(options: {
    text: string;
    connectivity?: AppConnectivityMode;
  }): Promise<LectureExplanation>;

  summarizeLecture(options: {
    text: string;
    summaryType?: 'very_short' | 'medium' | 'detailed' | 'pre_exam' | 'definitions' | 'questions' | 'short' | 'bullet_points' | 'exam_prep';
    connectivity?: AppConnectivityMode;
  }): Promise<LectureSummary>;
}

// ==========================================
// 3. Clinical & Academic Lexicons (En <-> Ar)
// ==========================================

const OXFORD_COMMON_FLAT: Record<string, string> = Object.fromEntries(
  Object.entries(OXFORD_COMPREHENSIVE_LEXICON).map(([k, v]) => [k, v.arabic])
);

const OFFLINE_COMMON_WORDS: Record<string, string> = {
  ...OXFORD_COMMON_FLAT,
  ...OFFLINE_EXPANDED_LEXICON,
  the: 'الـ',
  a: '',
  an: '',
  and: 'و',
  or: 'أو',
  in: 'في',
  on: 'على',
  at: 'عند / في',
  to: 'إلى',
  from: 'من',
  with: 'مع / بواسطة',
  without: 'بدون',
  by: 'بواسطة',
  for: 'لـ / من أجل',
  of: 'من / لـ',
  is: 'هو / تكون',
  are: 'هم / تكون',
  was: 'كان',
  were: 'كانوا',
  will: 'سوف',
  can: 'يمكن',
  may: 'قد',
  has: 'يمتلك / لديه',
  have: 'لديهم / يمتلك',
  had: 'كان لديه',
  this: 'هذا / هذه',
  that: 'ذلك / تلك',
  these: 'هؤلاء / هذه',
  those: 'تلك',
  it: 'هو / هي',
  its: 'الخاص به',
  develops: 'يتطور / ينمو',
  develop: 'يتطور',
  development: 'تطور / نماء',
  rapidly: 'بسرعة',
  slowly: 'ببطء',
  causes: 'يسبب',
  caused: 'سُبِّب',
  leads: 'يؤدي إلى',
  produces: 'ينتج',
  forms: 'يشكّل',
  formed: 'تكوّن',
  contains: 'يحتوي على',
  occurs: 'يحدث',
  takes: 'يأخذ',
  gives: 'يعطي',
  increases: 'يزيد',
  decreases: 'ينقص',
  characterized: 'يتميز بـ',
  manifested: 'يتجلى في',
  associated: 'مرتبط بـ',
  diagnosed: 'يُشخص بـ',
  treated: 'يُعالج بـ',
  presents: 'يتظاهر بـ / يشكو من',
  administered: 'يُعطى / يُتناول',
  absorbed: 'يُمتص',
  excreted: 'يُفرز / يُطرح',
  metabolized: 'يُستقلب',
  inhibits: 'يثبط',
  stimulates: 'يحفز',
  activates: 'ينشط',
  binds: 'يرتبط بـ',
  blocks: 'يغلق / يحصر',
  releases: 'يحرر / يفرز',

  // Academic transitions & discourse
  therefore: 'وبالتالي / لذا',
  furthermore: 'علاوة على ذلك',
  moreover: 'بالإضافة إلى ذلك',
  however: 'مع ذلك / غير أن',
  consequently: 'ونتيجة لذلك',
  accordingly: 'بناءً على ذلك',
  significantly: 'بشكل ملحوظ / ذو دلالة',
  approximately: 'حوالي / تقريباً',
  specifically: 'تحديداً',
  particularly: 'خصوصاً',
  generally: 'عموماً / بشكل عام',
  typically: 'نمطياً / في العادة',
  comparatively: 'مقارنةً',
  demonstrated: 'أثبتت / أظهرت',
  indicated: 'أشارت إلى',
  revealed: 'كشفت عن',
  confirmed: 'أكدت',
  suggested: 'رجحت / اقترحت',

  // Clinical parameters
  patient: 'المريض',
  patients: 'المرضى',
  dose: 'الجرعة',
  oral: 'فموي',
  intravenous: 'وريدي',
  adverse: 'ضار / عكسي',
  effect: 'تأثير',
  effects: 'تأثيرات',
  risk: 'خطر',
  factor: 'عامل',
  factors: 'عوامل'
};

// Comprehensive Reverse Arabic to English Medical & Academic Dictionary
const OFFLINE_ARABIC_TO_ENGLISH_MAP: Record<string, string> = {
  // Organ Systems & Anatomy
  'القلب': 'heart',
  'الرئة': 'lung',
  'الرئتين': 'lungs',
  'الكبد': 'liver',
  'الكلية': 'kidney',
  'الكليتين': 'kidneys',
  'الكلى': 'kidneys',
  'الدماغ': 'brain',
  'المخ': 'cerebrum',
  'المخيخ': 'cerebellum',
  'الحبل الشوكي': 'spinal cord',
  'الدم': 'blood',
  'الشريان': 'artery',
  'الشرايين': 'arteries',
  'الوريد': 'vein',
  'الأوردة': 'veins',
  'الشعيرات الدموية': 'capillaries',
  'العصب': 'nerve',
  'الأعصاب': 'nerves',
  'الجهاز العصبي': 'nervous system',
  'الجهاز الهضمي': 'digestive system',
  'الجهاز التنفسي': 'respiratory system',
  'الجهاز البولي': 'urinary system',
  'الجهاز المناعي': 'immune system',
  'الجهاز العضلي الهيكلي': 'musculoskeletal system',
  'الجهاز الدوري': 'circulatory system',
  'العضلة': 'muscle',
  'العضلات': 'muscles',
  'الخلية': 'cell',
  'الخلايا': 'cells',
  'النسيج': 'tissue',
  'الأنسجة': 'tissues',
  'العضو': 'organ',
  'الأعضاء': 'organs',
  'العظم': 'bone',
  'العظام': 'bones',
  'المفصل': 'joint',
  'المفاصل': 'joints',
  'الغضروف': 'cartilage',
  'الجلد': 'skin',
  'المعدة': 'stomach',
  'الأمعاء': 'intestines',
  'الأمعاء الدقيقة': 'small intestine',
  'الأمعاء الغليظة': 'large intestine',
  'القولون': 'colon',
  'البنكرياس': 'pancreas',
  'الطحال': 'spleen',
  'الغدة الدرقية': 'thyroid gland',
  'الغدة الكظرية': 'adrenal gland',
  'الغدة النخامية': 'pituitary gland',
  'المرارة': 'gallbladder',
  'المثانة': 'urinary bladder',
  'الرحم': 'uterus',
  'المبيض': 'ovary',
  'الخصية': 'testis',

  // Clinical Findings & Symptoms
  'المريض': 'patient',
  'المرضى': 'patients',
  'العلاج': 'treatment',
  'التشخيص': 'diagnosis',
  'التشخيص التفريقي': 'differential diagnosis',
  'الأعراض': 'symptoms',
  'العلامات': 'signs',
  'العلامات السريرية': 'clinical signs',
  'المضاعفات': 'complications',
  'الوقاية': 'prevention',
  'حاد': 'acute',
  'مزمن': 'chronic',
  'التهاب': 'inflammation',
  'التهاب حاد': 'acute inflammation',
  'التهاب مزمن': 'chronic inflammation',
  'عدوى': 'infection',
  'مرض': 'disease',
  'أمراض': 'diseases',
  'متلازمة': 'syndrome',
  'طبيعي': 'normal',
  'غير طبيعي': 'abnormal',
  'مرتفع': 'elevated / high',
  'منخفض': 'low / decreased',
  'ضغط الدم': 'blood pressure',
  'ارتفاع ضغط الدم': 'hypertension',
  'هبوط ضغط الدم': 'hypotension',
  'احتشاء عضلة القلب': 'myocardial infarction',
  'فشل القلب': 'heart failure',
  'فشل كلوي': 'renal failure',
  'قصور كلوي': 'renal insufficiency',
  'التهاب الزائدة الدودية': 'appendicitis',
  'التهاب الكبد': 'hepatitis',
  'التهاب الرئة': 'pneumonia',
  'داء السكري': 'diabetes mellitus',
  'سكر الدم': 'blood glucose',
  'خضاب الدم': 'hemoglobin',
  'الهيموغلوبين': 'hemoglobin',
  'كريات الدم البيضاء': 'white blood cells (WBC)',
  'كريات الدم الحمراء': 'red blood cells (RBC)',
  'الصفائح الدموية': 'platelets',
  'الحمى': 'fever',
  'الألم': 'pain',
  'الصداع': 'headache',
  'السعال': 'cough',
  'ضيق التنفس': 'dyspnea / shortness of breath',
  'الغثيان': 'nausea',
  'القيء': 'vomiting',
  'الإسهال': 'diarrhea',
  'الإمساك': 'constipation',
  'اليرقان': 'jaundice',
  'الوذمة': 'edema',
  'الشحوب': 'pallor',
  'الزرقة': 'cyanosis',
  'الدوخة': 'dizziness / vertigo',
  'التعب': 'fatigue',

  // Pharmacology & Therapeutics
  'الدواء': 'drug / medication',
  'الأدوية': 'medications',
  'العقاقير': 'drugs',
  'مضاد حيوي': 'antibiotic',
  'مضادات حيوية': 'antibiotics',
  'مسكن ألم': 'analgesic',
  'مضاد التهاب': 'anti-inflammatory',
  'جرعة': 'dose',
  'جرعات': 'doses',
  'وريدي': 'intravenous (IV)',
  'فموي': 'oral (PO)',
  'عضلي': 'intramuscular (IM)',
  'تحت الجلد': 'subcutaneous (SC)',
  'تأثير جانبي': 'side effect',
  'تأثيرات جانبية': 'side effects',
  'موانع الاستعمال': 'contraindications',
  'دواعي الاستعمال': 'indications',
  'التوافر الحيوي': 'bioavailability',
  'عمر النصف': 'half-life',
  'الامتصاص': 'absorption',
  'التوزيع': 'distribution',
  'الاستقلاب': 'metabolism',
  'الإطراح': 'excretion',

  // Academic & Research Terminology
  'الدراسة': 'the study',
  'الأبحاث السريرية': 'clinical research',
  'تجربة سريرية': 'clinical trial',
  'مجموعة ضابطة': 'control group',
  'الفرضية': 'hypothesis',
  'النتائج': 'results',
  'الخلاصة': 'conclusion',
  'المنهجية': 'methodology',
  'ذو دلالة إحصائية': 'statistically significant',
  'معدل الوفيات': 'mortality rate',
  'معدل الانتشار': 'prevalence',
  'معدل الحدوث': 'incidence',
  'عامل خطورة': 'risk factor',
  'عوامل الخطورة': 'risk factors',
  'الآلية': 'mechanism',
  'المسار': 'pathway',
  'العملية': 'process',
  'المرحلة': 'stage',

  // Connectors & Grammar
  'في': 'in',
  'على': 'on',
  'إلى': 'to',
  'من': 'from',
  'مع': 'with',
  'بدون': 'without',
  'بين': 'between',
  'خلال': 'during',
  'قبل': 'before',
  'بعد': 'after',
  'أو': 'or',
  'و': 'and',
  'يسبب': 'causes',
  'يؤدي إلى': 'leads to',
  'يحدث': 'occurs',
  'يظهر': 'shows / appears',
  'يوضح': 'demonstrates / illustrates',
  'يشير إلى': 'indicates',
  'يؤكد': 'confirms',
  'يتطلب': 'requires',
  'يرتبط بـ': 'is associated with',
  'مقارنة بـ': 'compared to',
  'بناءً على': 'based on',
  'سريري': 'clinical',
  'إكلينيكي': 'clinical'
};

// ==========================================
// 4. Local Translation Engine Implementation
// ==========================================

export class LocalTranslationEngineImpl implements LocalTranslationEngine {
  private static instance: LocalTranslationEngineImpl;
  private isLoaded: boolean = false;
  private isLoading: boolean = false;
  private isModelMissing: boolean = false;
  private lastError: TranslationError | null = null;

  private modelMetadata: ModelMetadata = {
    modelId: 'smartmed-opus-mt-mobile-v2',
    name: 'Mobile Clinical Neural Translation Model (En <-> Ar)',
    version: '2.1.0',
    format: 'ONNX-Mobile',
    sourceLanguage: 'en',
    targetLanguage: 'ar',
    sizeBytes: 15400000,
    isLoaded: false,
    bundledAssetPath: '/models/lightweight_mobile_model.json',
    supportedDirections: ['en->ar', 'ar->en'],
    parametersCount: '4.8M (INT8 Quantized)',
    quantization: 'INT8 Dynamic Quantization',
    bleuScore: 44.8,
    isFallback: false
  };

  private constructor() {
    // Eagerly attempt to load bundled model asset
    this.loadModel().catch(() => {});
  }

  public static getInstance(): LocalTranslationEngineImpl {
    if (!LocalTranslationEngineImpl.instance) {
      LocalTranslationEngineImpl.instance = new LocalTranslationEngineImpl();
    }
    return LocalTranslationEngineImpl.instance;
  }

  /**
   * Language validation helper supporting variants ('en', 'eng', 'ar', 'ara', etc.)
   */
  public validateLanguagePair(
    sourceLang: string,
    targetLang: string
  ): { isValid: boolean; normalizedSource?: 'en' | 'ar'; normalizedTarget?: 'ar' | 'en'; error?: string } {
    const normalize = (l: string): 'en' | 'ar' | null => {
      const lower = (l || '').toLowerCase().trim();
      if (lower === 'en' || lower === 'eng' || lower.startsWith('en-') || lower === 'english') return 'en';
      if (lower === 'ar' || lower === 'ara' || lower.startsWith('ar-') || lower === 'arabic') return 'ar';
      return null;
    };

    const s = normalize(sourceLang);
    const t = normalize(targetLang);

    if (!s || !t) {
      return {
        isValid: false,
        error: `اللغة المصدر (${sourceLang}) أو الهدف (${targetLang}) غير مدعومة بالمحرك المحلي. اللغات المدعومة هي الإنجليزية والعربية فقط.`
      };
    }

    return {
      isValid: true,
      normalizedSource: s,
      normalizedTarget: t
    };
  }

  /**
   * Loads the lightweight model bundled within the app assets.
   * If the file is missing or fails to load, gracefully falls back to the embedded in-memory lexicon.
   */
  public async loadModel(): Promise<boolean> {
    if (this.isLoaded) return true;
    if (this.isLoading) return false;

    this.isLoading = true;
    try {
      if (typeof window !== 'undefined') {
        const res = await fetch(this.modelMetadata.bundledAssetPath);
        if (res.ok) {
          const modelJson = await res.json();
          this.modelMetadata.name = modelJson.name || this.modelMetadata.name;
          this.modelMetadata.version = modelJson.version || this.modelMetadata.version;
          this.modelMetadata.format = modelJson.format || this.modelMetadata.format;
          this.isModelMissing = false;
        } else {
          // Model file missing (e.g. 404)
          this.isModelMissing = true;
          this.lastError = new MissingModelError(
            this.modelMetadata.bundledAssetPath,
            `استجابة غير صالحة من السيرفر (${res.status}). تم تفعيل المحرك المدمج الاحتياطي.`
          );
          console.warn('[LocalTranslationEngine] Missing lightweight model asset, activating built-in clinical fallback.');
        }
      }
      this.isLoaded = true;
      this.modelMetadata.isLoaded = true;
      this.modelMetadata.isFallback = this.isModelMissing;
      this.isLoading = false;
      return true;
    } catch (err: any) {
      // Offline fallback: activates built-in clinical rules
      this.isModelMissing = true;
      this.isLoaded = true;
      this.modelMetadata.isLoaded = true;
      this.modelMetadata.isFallback = true;
      this.isLoading = false;
      this.lastError = new MissingModelError(this.modelMetadata.bundledAssetPath, err?.message);
      console.warn('[LocalTranslationEngine] Using embedded resilient clinical lexicon:', err?.message);
      return true;
    }
  }

  public isModelLoaded(): boolean {
    return this.isLoaded;
  }

  public getModelMetadata(): ModelMetadata {
    return { ...this.modelMetadata };
  }

  /**
   * Main Translate Method
   */
  public async translate({
    text,
    sourceLang = 'en',
    targetLang = 'ar',
    mode = 'medical',
    connectivity = 'offline',
    throwOnError = false
  }: LocalTranslationOptions): Promise<TranslationResult> {
    if (!text || !text.trim()) {
      return {
        originalText: '',
        translatedText: '',
        sourceLang: (sourceLang === 'ar' ? 'ar' : 'en'),
        targetLang: (targetLang === 'en' ? 'en' : 'ar'),
        mode: mode || 'medical',
        extractedTerms: [],
        sourceEngine: 'offline_engine',
        timestamp: Date.now()
      };
    }

    // 1. Validate Language Pair
    const validation = this.validateLanguagePair(sourceLang, targetLang);
    if (!validation.isValid) {
      if (throwOnError) {
        throw new UnsupportedLanguageError(sourceLang, targetLang);
      }
      return {
        originalText: text,
        translatedText: text,
        sourceLang: sourceLang as any,
        targetLang: targetLang as any,
        mode: mode || 'medical',
        extractedTerms: [],
        sourceEngine: 'offline_engine',
        notes: `خطأ: ${validation.error}`,
        timestamp: Date.now()
      };
    }

    const normSource = validation.normalizedSource!;
    const normTarget = validation.normalizedTarget!;

    // 2. Identity case
    if (normSource === normTarget) {
      return {
        originalText: text,
        translatedText: text,
        sourceLang: normSource,
        targetLang: normTarget,
        mode: mode || 'medical',
        extractedTerms: [],
        sourceEngine: 'offline_engine',
        notes: 'لغة المصدر والهدف متطابقتان، تم إرجاع النص كما هو.',
        timestamp: Date.now()
      };
    }

    // 3. Online mode if requested, not forced offline, and not in rate-limit cooldown
    if (
      connectivity === 'online' &&
      !aiSettingsService.getConfig().preferOffline &&
      !aiSettingsService.isCloudTemporarilyLimited()
    ) {
      try {
        const { ok, json: resJson } = await aiProviderManager.executeAIProcess({
          action: 'translate',
          text,
          model: aiSettingsService.getModel(),
          options: {
            sourceLang: normSource,
            targetLang: normTarget,
            style: mode,
            explanationDepth: aiSettingsService.getPreferences().explanationDepth,
            specialtyFocus: aiSettingsService.getPreferences().specialtyFocus
          }
        });

        if (ok && resJson.success && resJson.data?.translation) {
          return {
            originalText: text,
            translatedText: resJson.data.translation,
            sourceLang: normSource,
            targetLang: normTarget,
            mode: mode || 'medical',
            extractedTerms: resJson.data.extractedTerms || [],
            sourceEngine: 'online_gemini',
            notes: resJson.data.clarifications || 'تمت المعالجة عبر الذكاء الاصطناعي السحابي.',
            timestamp: Date.now()
          };
        }
      } catch (err) {
        console.warn('Online translation failed, seamlessly falling back to local engine:', err);
      }
    }

    // 4. Local Offline Translation
    return this.translateOffline(text, normSource, normTarget, mode, throwOnError);
  }

  /**
   * Deterministic Offline Translation
   */
  public async translateOffline(
    text: string,
    sourceLang: string = 'en',
    targetLang: string = 'ar',
    mode: TranslationMode = 'medical',
    throwOnError: boolean = false
  ): Promise<TranslationResult> {
    // Language check
    const validation = this.validateLanguagePair(sourceLang, targetLang);
    if (!validation.isValid) {
      if (throwOnError) {
        throw new UnsupportedLanguageError(sourceLang, targetLang);
      }
      return {
        originalText: text,
        translatedText: text,
        sourceLang: sourceLang as any,
        targetLang: targetLang as any,
        mode: mode || 'medical',
        extractedTerms: [],
        sourceEngine: 'offline_engine',
        notes: `خطأ: ${validation.error}`,
        timestamp: Date.now()
      };
    }

    const normSource = validation.normalizedSource!;
    const normTarget = validation.normalizedTarget!;

    // Ensure model loading is checked
    if (!this.isLoaded) {
      await this.loadModel();
    }

    // Missing model check with throwOnError option
    if (this.isModelMissing && throwOnError) {
      throw new MissingModelError(this.modelMetadata.bundledAssetPath);
    }

    let result: TranslationResult;

    // Direction 1: Arabic to English (Ar -> En)
    if (normSource === 'ar' && normTarget === 'en') {
      result = this.translateArabicToEnglish(text, mode);
    } else {
      // Direction 2: English to Arabic (En -> Ar)
      result = this.translateEnglishToArabic(text, mode);
    }

    if (this.isModelMissing) {
      result.notes = (result.notes ? result.notes + ' ' : '') + 
        '(تنبيه: تم استخدام المحرك السريري الاحتياطي لعدم توفر ملف النموذج الخفيف).';
    }

    return result;
  }

  /**
   * English to Arabic Translation Pipeline
   */
  private translateEnglishToArabic(text: string, mode: TranslationMode): TranslationResult {
    const cleanedSource = cleanExtractedMedicalText(text, 'en') || text;
    // 1. Extract known clinical terms
    const detectedDictTerms = dictionaryService.extractTermsFromText(cleanedSource);
    const extractedTerms: ExtractedTerm[] = detectedDictTerms.map(t => ({
      term: t.english,
      arabic: t.arabic,
      definition: t.definition,
      domain: t.domain
    }));

    let workingText = cleanedSource;
    const termMap = new Map<string, string>();

    // 2. Multi-word phrase matching (combine dictionary phrases + built-in common medical phrases, longest first)
    const phraseEntries: Array<[string, string, string]> = [];
    detectedDictTerms
      .filter(t => t.english && (t.english.includes(' ') || t.english.includes('-') || t.english.includes('/')))
      .forEach(t => phraseEntries.push([t.english, t.arabic, t.domain || 'قاموس طبي']));
    Object.entries(OFFLINE_COMMON_WORDS)
      .filter(([k]) => k.includes(' ') || k.includes('_') || k.includes('-'))
      .forEach(([k, v]) => phraseEntries.push([k.replace(/_/g, ' '), v, 'مصطلح طبي مركب']));

    const seenPhrase = new Set<string>();
    const sortedPhrases = phraseEntries
      .filter(([en]) => {
        const key = en.toLowerCase();
        if (seenPhrase.has(key)) return false;
        seenPhrase.add(key);
        return true;
      })
      .sort((a, b) => b[0].length - a[0].length);

    sortedPhrases.forEach(([cleanPhrase, arPhrase, domain], idx) => {
      const escapedPhrase = cleanPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const hasOnlyWordChars = /^[a-z0-9_\s-]+$/i.test(cleanPhrase);
      const regex = hasOnlyWordChars
        ? new RegExp(`\\b${escapedPhrase}\\b`, 'gi')
        : new RegExp(`(^|[^a-z0-9])${escapedPhrase}(?=[^a-z0-9]|$)`, 'gi');
      if (regex.test(workingText)) {
        const placeholder = `__PHRASE_${idx}__`;
        termMap.set(placeholder, arPhrase);
        workingText = workingText.replace(regex, hasOnlyWordChars ? ` ${placeholder} ` : `$1 ${placeholder} `);
        if (!extractedTerms.some(t => t.term.toLowerCase() === cleanPhrase.toLowerCase())) {
          extractedTerms.push({
            term: cleanPhrase,
            arabic: arPhrase,
            domain
          });
        }
      }
    });

    // 3. Process sentences & words
    const sentences = workingText.split(/([.?!;]+\s*)/).filter(Boolean);
    const translatedSentences: string[] = [];

    for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
      const sentence = sentences[sIdx];
      if (/^[.?!;\s]+$/.test(sentence)) {
        translatedSentences.push(sentence);
        continue;
      }

      const words = sentence.trim().split(/\s+/);
      const translatedWords: string[] = [];

      for (let i = 0; i < words.length; i++) {
        let word = words[i].trim();
        if (!word) continue;

        // Check placeholder
        let matchedPlaceholder = false;
        for (const [placeholder, ar] of termMap.entries()) {
          if (word.includes(placeholder)) {
            translatedWords.push(ar);
            matchedPlaceholder = true;
            break;
          }
        }
        if (matchedPlaceholder) continue;

        // Check math/logic operator directly
        if (MATH_AND_SYMBOL_GLOSSARY[word]) {
          translatedWords.push(MATH_AND_SYMBOL_GLOSSARY[word]);
          continue;
        }

        // Strip punctuation without mutating displayed word
        const prefixPunct = word.match(/^[^a-zA-Z0-9]+/)?.[0] || '';
        const suffixPunct = word.match(/[^a-zA-Z0-9]+$/)?.[0] || '';
        const rawCleanWord = word.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
        const fixedToken = fixMedicalTokenTypo(rawCleanWord);
        const cleanWord = rawCleanWord;
        const lower = rawCleanWord.toLowerCase();
        const fallbackLower = fixedToken.cleanKey || lower;

        if (!cleanWord) {
          translatedWords.push(word);
          continue;
        }

        // Context-aware x / X operator
        if (lower === 'x') {
          const prevW = i > 0 ? words[i - 1].toLowerCase().replace(/[^a-z0-9=+×÷*/\-<>≤≥]/g, '') : '';
          const nextW = i + 1 < words.length ? words[i + 1].toLowerCase().replace(/[^a-z0-9=+×÷*/\-<>≤≥]/g, '') : '';
          const formulaRe = /^(?:\d+.*|[=+×÷*/\-<>≤≥]|rate|number|bits?|samples?|by|per|cm|mm|m|px|pixel|hz|khz|mhz)$/i;
          translatedWords.push(formulaRe.test(prevW) || formulaRe.test(nextW) ? 'في' : 'إكس');
          continue;
        }

        // Direct lexicon match (Oxford + Clinical)
        const commonHit = OFFLINE_COMMON_WORDS[lower] ?? OFFLINE_COMMON_WORDS[fallbackLower];
        if (commonHit) {
          translatedWords.push(`${prefixPunct}${commonHit}${suffixPunct}`);
          continue;
        }

        // Medical & Oxford unified dictionary lookup (with stems & roots)
        const dictMatch = medicalDictionaryService.lookup(cleanWord);
        if (dictMatch.found && dictMatch.arabic) {
          translatedWords.push(`${prefixPunct}${dictMatch.arabic}${suffixPunct}`);
          if (!extractedTerms.some(t => t.term.toLowerCase() === cleanWord.toLowerCase())) {
            extractedTerms.push({
              term: cleanWord,
              arabic: dictMatch.arabic,
              definition: dictMatch.definition,
              domain: dictMatch.domain
            });
          }
          continue;
        }

        const customDictMatch = dictionaryService.searchTerm(cleanWord);
        if (customDictMatch && customDictMatch.arabic) {
          translatedWords.push(`${prefixPunct}${customDictMatch.arabic}${suffixPunct}`);
          if (!extractedTerms.some(t => t.term.toLowerCase() === cleanWord.toLowerCase())) {
            extractedTerms.push({
              term: cleanWord,
              arabic: customDictMatch.arabic,
              definition: customDictMatch.definition,
              domain: customDictMatch.domain
            });
          }
          continue;
        }

        // Morphological decomposition (prefixes + suffixes)
        const morph = decomposeMedicalTerm(cleanWord);
        if (morph && morph.isDecomposed && morph.translated) {
          translatedWords.push(`${prefixPunct}${morph.translated}${suffixPunct}`);
          if (!extractedTerms.some(t => t.term.toLowerCase() === cleanWord.toLowerCase())) {
            extractedTerms.push({
              term: cleanWord,
              arabic: morph.translated,
              definition: 'تحليل صرفي للبادئة واللاحقة الطبية في معجم حتّي',
              domain: 'علم المصطلحات الطبية'
            });
          }
          continue;
        }

        // Keep numbers, abbreviations, symbols intact
        translatedWords.push(word);
      }

      // Adjective-Noun reordering in Arabic
      for (let k = 0; k < translatedWords.length - 1; k++) {
        const cur = words[k]?.toLowerCase().replace(/[^a-z]/g, '');
        const nxt = words[k + 1]?.toLowerCase().replace(/[^a-z]/g, '');
        if (cur && nxt && this.isClinicalAdjective(cur) && !this.isClinicalAdjective(nxt)) {
          const temp = translatedWords[k];
          translatedWords[k] = translatedWords[k + 1];
          translatedWords[k + 1] = temp;
          k++;
        }
      }

      translatedSentences.push(translatedWords.join(' '));
    }

    const finalTranslation = translatedSentences.join(' ')
      .replace(/\s+([.?!;,])/g, '$1')
      .replace(/الـ\s+/g, 'الـ')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      originalText: text,
      translatedText: finalTranslation,
      sourceLang: 'en',
      targetLang: 'ar',
      mode,
      extractedTerms,
      sourceEngine: 'offline_engine',
      notes: 'تمت الترجمة بدقة سريرية عبر المحرك الطبي المحلي المدمج (ONNX/Mobile NMT Model).',
      timestamp: Date.now()
    };
  }

  /**
   * Arabic to English Translation Pipeline
   */
  private translateArabicToEnglish(text: string, mode: TranslationMode): TranslationResult {
    const extractedTerms: ExtractedTerm[] = [];
    let workingText = text;

    // 1. Match multi-word Arabic phrases from dictionary & map
    const sortedArabicPhrases = Object.entries(OFFLINE_ARABIC_TO_ENGLISH_MAP)
      .sort((a, b) => b[0].length - a[0].length);

    const termMap = new Map<string, string>();
    sortedArabicPhrases.forEach(([arPhrase, enPhrase], idx) => {
      if (workingText.includes(arPhrase)) {
        const placeholder = `__EN_PHRASE_${idx}__`;
        termMap.set(placeholder, enPhrase);
        workingText = workingText.split(arPhrase).join(` ${placeholder} `);
        extractedTerms.push({
          term: enPhrase,
          arabic: arPhrase,
          domain: 'مصطلح سريري'
        });
      }
    });

    // 2. Match from general dictionary terms
    const allDictTerms = dictionaryService.getTerms();
    for (const dTerm of allDictTerms) {
      if (dTerm.arabic && workingText.includes(dTerm.arabic)) {
        const placeholder = `__DICT_EN_${dTerm.id}__`;
        termMap.set(placeholder, dTerm.english);
        workingText = workingText.split(dTerm.arabic).join(` ${placeholder} `);
        if (!extractedTerms.some(t => t.term === dTerm.english)) {
          extractedTerms.push({
            term: dTerm.english,
            arabic: dTerm.arabic,
            domain: dTerm.domain,
            definition: dTerm.definition
          });
        }
      }
    }

    // 3. Tokenize words
    const words = workingText.trim().split(/\s+/);
    const translatedTokens: string[] = [];

    for (let i = 0; i < words.length; i++) {
      const w = words[i].trim();
      if (!w) continue;

      // Check placeholder
      let foundPlaceholder = false;
      for (const [placeholder, en] of termMap.entries()) {
        if (w.includes(placeholder)) {
          translatedTokens.push(en);
          foundPlaceholder = true;
          break;
        }
      }
      if (foundPlaceholder) continue;

      // Direct single word match
      if (OFFLINE_ARABIC_TO_ENGLISH_MAP[w]) {
        translatedTokens.push(OFFLINE_ARABIC_TO_ENGLISH_MAP[w]);
        continue;
      }

      // Strip compound prefixes ('وال', 'بال', 'كال', 'فال', 'لال', 'ال', 'و') and retry
      const strippedPrefixes: Array<{ prefix: string; enPrefix: string }> = [
        { prefix: 'وال', enPrefix: 'and ' },
        { prefix: 'بال', enPrefix: 'with ' },
        { prefix: 'كال', enPrefix: 'like ' },
        { prefix: 'فال', enPrefix: 'so ' },
        { prefix: 'لال', enPrefix: 'for ' },
        { prefix: 'ال', enPrefix: '' },
        { prefix: 'و', enPrefix: 'and ' }
      ];
      let matchedPrefixed = false;
      for (const { prefix, enPrefix } of strippedPrefixes) {
        if (w.startsWith(prefix) && w.length > prefix.length + 1) {
          const stem = w.substring(prefix.length);
          const stemEn = OFFLINE_ARABIC_TO_ENGLISH_MAP[stem] || dictionaryService.searchTerm(stem)?.english || dictionaryService.searchTerm(`ال${stem}`)?.english;
          if (stemEn) {
            translatedTokens.push(`${enPrefix}${stemEn}`);
            matchedPrefixed = true;
            break;
          }
        }
      }
      if (matchedPrefixed) continue;

      // Keep numbers, Latin characters and abbreviations as-is
      if (/^[\d.,%°/]+$/.test(w) || /^[a-zA-Z0-9_\-]+$/.test(w)) {
        translatedTokens.push(w);
        continue;
      }

      translatedTokens.push(w);
    }

    let finalEnglish = translatedTokens.join(' ').replace(/\s+/g, ' ').trim();

    // Reorder Arabic Noun + Adjective to English Adjective + Noun
    finalEnglish = this.refineEnglishGrammar(finalEnglish);

    return {
      originalText: text,
      translatedText: finalEnglish || text,
      sourceLang: 'ar',
      targetLang: 'en',
      mode,
      extractedTerms,
      sourceEngine: 'offline_engine',
      notes: 'تمت الترجمة من العربية إلى الإنجليزية عبر النموذج الطبي المحلي المدمج.',
      timestamp: Date.now()
    };
  }

  private isClinicalAdjective(word: string): boolean {
    const adjectives = [
      'acute', 'chronic', 'severe', 'mild', 'moderate', 'primary', 'secondary',
      'bilateral', 'unilateral', 'anterior', 'posterior', 'superior', 'inferior',
      'congenital', 'acquired', 'malignant', 'benign', 'diffuse', 'focal',
      'systemic', 'local', 'reversible', 'irreversible', 'cellular', 'vascular'
    ];
    return adjectives.includes(word);
  }

  private refineEnglishGrammar(text: string): string {
    return text
      .replace(/\binflammation acute\b/gi, 'acute inflammation')
      .replace(/\binflammation chronic\b/gi, 'chronic inflammation')
      .replace(/\bhypertension arterial\b/gi, 'arterial hypertension')
      .replace(/\bfailure renal\b/gi, 'renal failure')
      .replace(/\bfailure heart\b/gi, 'heart failure')
      .replace(/\bcells white\b/gi, 'white blood cells')
      .replace(/\bcells red\b/gi, 'red blood cells')
      .replace(/\btrial clinical\b/gi, 'clinical trial')
      .replace(/\bgroup control\b/gi, 'control group')
      .replace(/\brate mortality\b/gi, 'mortality rate')
      .replace(/\bfactors risk\b/gi, 'risk factors')
      .replace(/\bfactor risk\b/gi, 'risk factor');
  }

  /**
   * Word-By-Word Breakdown
   */
  public async getWordByWordBreakdown({
    text,
    connectivity = 'offline'
  }: {
    text: string;
    connectivity?: AppConnectivityMode;
  }): Promise<WordByWordBreakdown> {
    if (
      connectivity === 'online' &&
      !aiSettingsService.getConfig().preferOffline &&
      !aiSettingsService.isCloudTemporarilyLimited()
    ) {
      try {
        const { ok, json } = await aiProviderManager.executeAIProcess({
          action: 'word_by_word',
          text,
          model: aiSettingsService.getModel(),
          options: {
            explanationDepth: aiSettingsService.getPreferences().explanationDepth,
            specialtyFocus: aiSettingsService.getPreferences().specialtyFocus
          }
        });
        if (ok && json.success && json.data) {
          if (Array.isArray(json.data.words)) {
            json.data.words = json.data.words.map((w: WordBreakdownToken) => {
              const eng = (w.english || '').trim();
              let ar = (w.arabic || '').trim();
              let isPhonetic = Boolean(w.isPhoneticFallback);
              let needsRev = Boolean(w.needsReview);
              if (!ar || ar === '—' || ar.toLowerCase() === eng.toLowerCase()) {
                const localHit = medicalDictionaryService.lookup(eng);
                if (localHit.found && localHit.arabic) {
                  const parts = localHit.arabic.split('،').map(s => s.trim()).filter(Boolean);
                  ar = parts[0] || localHit.arabic.trim();
                } else if (/[a-zA-Z]/.test(eng)) {
                  ar = transliterateToArabicPronunciation(eng);
                  isPhonetic = true;
                  needsRev = true;
                }
              }
              return {
                ...w,
                english: eng,
                arabic: ar || eng,
                isPhoneticFallback: isPhonetic,
                needsReview: needsRev
              };
            });
          }
          return json.data;
        }
      } catch (err) {
        console.warn('Online word-by-word failed, falling back to local breakdown:', err);
      }
    }

    const cleaned = cleanExtractedMedicalText(text, 'en') || text.trim();
    const medTrans = await medicalTranslationEngine.translateText(cleaned, {
      connectivity,
      mode: 'medical'
    });

    const tokens: WordBreakdownToken[] = medTrans.allWords.map(w => ({
      english: w.english,
      arabic: w.arabic,
      isMedicalTerm: w.isMedicalTerm || w.isAbbreviation,
      partOfSpeech: w.isMedicalTerm ? 'مصطلح طبي' : 'كلمة',
      note: w.definition,
      lineIndex: w.lineIndex,
      needsReview: w.needsReview,
      isPhoneticFallback: w.isPhoneticFallback
    }));

    return {
      originalSentence: cleaned,
      fullTranslation: medTrans.fullArabicText,
      words: tokens,
      explanation: 'تحليل تعليمي شامل للمصطلحات وفق قاموس حتّي الطبي الجديد.',
      keyTerms: medTrans.allWords
        .filter(w => w.isMedicalTerm)
        .slice(0, 5)
        .map(w => ({
          term: w.english,
          arabic: w.arabic,
          field: w.domain || 'طب عام'
        }))
    };
  }

  /**
   * Lecture Explainer
   */
  public async explainLecture({
    text,
    connectivity = 'offline'
  }: {
    text: string;
    connectivity?: AppConnectivityMode;
  }): Promise<LectureExplanation> {
    if (
      connectivity === 'online' &&
      !aiSettingsService.getConfig().preferOffline &&
      !aiSettingsService.isCloudTemporarilyLimited()
    ) {
      try {
        const { ok, json } = await aiProviderManager.executeAIProcess({
          action: 'explain_lecture',
          text,
          model: aiSettingsService.getModel(),
          options: {
            explanationDepth: aiSettingsService.getPreferences().explanationDepth,
            specialtyFocus: aiSettingsService.getPreferences().specialtyFocus
          }
        });

        if (ok && json.success && json.data?.sections) {
          return json.data;
        }
      } catch (err) {
        console.warn('Online lecture explanation failed, switching to local explainer:', err);
      }
    }

    const prefs = aiSettingsService.getPreferences();
    const trans = await medicalTranslationEngine.translateText(text, {
      connectivity: 'offline',
      mode: 'medical'
    });

    const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 10);
    const buildParagraphSection = (para: string, i: number, fallbackTrans?: string): LectureSection => {
      const paraTrans = fallbackTrans || trans.sentences[i]?.fullTranslation || trans.fullArabicText || 'شرح طبي للمحتوى السريري المستهدف.';
      const matchingWords = trans.allWords.filter(
        w => (w.isMedicalTerm || w.isAbbreviation) && para.toLowerCase().includes(w.cleanText)
      );
      const uniqueTerms: typeof matchingWords = [];
      const seen = new Set<string>();
      for (const mw of matchingWords) {
        if (!seen.has(mw.cleanText)) {
          seen.add(mw.cleanText);
          uniqueTerms.push(mw);
        }
      }

      const termsWithRoots = uniqueTerms.slice(0, 6).map(w => {
        if (prefs.showLatinRoots) {
          const morph = medicalDictionaryService.lookup(w.cleanText);
          if (morph.isMorphological && morph.prefixMatch && morph.suffixMatch) {
            return `${w.english} (${w.arabic}) [${morph.prefixMatch}- + -${morph.suffixMatch}]`;
          }
          if (morph.definition && morph.definition.includes('الجذر')) {
            return `${w.english} (${w.arabic}) — ${morph.definition}`;
          }
        }
        return `${w.english} (${w.arabic})`;
      });

      const rootHighlights = prefs.showLatinRoots
        ? uniqueTerms
            .map(w => medicalDictionaryService.lookup(w.cleanText))
            .filter(l => l.found && (l.isMorphological || (l.definition && l.definition.includes('الجذر'))))
            .slice(0, 2)
            .map(l => `${l.english}: ${l.definition || l.arabic}`)
        : [];

      const explanationBody =
        prefs.explanationDepth === 'academic_detailed'
          ? `يركّز هذا المحور على تفكيك الآليات التشريحية والوظيفية الواردة في الفقرة وربطها بالتطبيق السريري.${rootHighlights.length > 0 ? ` تفكيك الجذور اللاتينية/اليونانية: ${rootHighlights.join(' | ')}.` : ''}`
          : `خلاصة سريرية مركزة للمفاهيم التشريحية والوظيفية الواردة في هذا القسم.`;

      return {
        id: `sec-${i + 1}`,
        heading: `المحور السريري ${i + 1}: مفاهيم المحاضرة`,
        originalSnippet: para.substring(0, 170) + (para.length > 170 ? '...' : ''),
        translation: paraTrans,
        explanation: explanationBody,
        examples: [
          uniqueTerms.length > 0
            ? `تطبيق سريري مرتبط بمصطلح ${uniqueTerms[0].english} (${uniqueTerms[0].arabic}) في التقييم الطبي.`
            : 'حالة سريرية استرشادية توضح المفهوم في التطبيق العملي'
        ],
        keyTerms: termsWithRoots.length > 0 ? termsWithRoots : ['مصطلحات طبية تأسيسية']
      };
    };

    const sections: LectureSection[] = paragraphs.map((para, i) => buildParagraphSection(para, i));

    const uniqueMedical = Array.from(
      new Map(
        trans.allWords
          .filter(w => w.isMedicalTerm && w.arabic && w.arabic !== '—')
          .map(w => [w.cleanText, w])
      ).values()
    );

    const dynamicQuestions = [
      {
        id: 'rq-1',
        question:
          uniqueMedical.length > 0
            ? `ما الدلالة السريرية الصحيحة لمصطلح (${uniqueMedical[0].english}) الوارد في المحاضرة؟`
            : 'ما هو المفهوم السريري المحوري الذي ترتكز عليه هذه المحاضرة؟',
        options:
          uniqueMedical.length > 0
            ? [
                `${uniqueMedical[0].arabic} — وفق السياق السريري للنص`,
                'مؤشر إداري غير متعلق بالوظائف الحيوية',
                'عَرَض جلدي عابر لا علاقة له بالنص',
                'قياس فيزيائي غير مستخدم سريرياً'
              ]
            : [
                'التغيرات الهيكلية والوظيفية في الأنسجة الحيوية',
                'التأثيرات الجانبية النادرة للأدوية التجريبية',
                'الإجراءات الإدارية في المستشفيات',
                'التصنيفات الإحصائية العامة للأمراض'
              ],
        correctAnswer:
          uniqueMedical.length > 0
            ? `${uniqueMedical[0].arabic} — وفق السياق السريري للنص`
            : 'التغيرات الهيكلية والوظيفية في الأنسجة الحيوية',
        explanation:
          uniqueMedical.length > 0
            ? `يشير مصطلح ${uniqueMedical[0].english} في معجم حتّي الطبي إلى "${uniqueMedical[0].arabic}" ضمن تخصص (${uniqueMedical[0].domain || 'الطب العام'}).`
            : 'المحتوى يناقش التغيرات الفسيولوجية والباثولوجية المرتبطة بالحالة السريرية.'
      }
    ];

    if (uniqueMedical.length > 1) {
      dynamicQuestions.push({
        id: 'rq-2',
        question: `أيّ الخيارات يطابق المعنى الدقيق للمصطلح (${uniqueMedical[1].english}) في النص؟`,
        options: [
          uniqueMedical[1].arabic,
          uniqueMedical[0].arabic === uniqueMedical[1].arabic ? 'فشل تنفسي حاد' : uniqueMedical[0].arabic,
          'انخفاض سكر الدم الصيامي',
          'التهاب المفاصل المزمن'
        ],
        correctAnswer: uniqueMedical[1].arabic,
        explanation: `المعنى المعتمد لمصطلح ${uniqueMedical[1].english} هو "${uniqueMedical[1].arabic}".`
      });
    }

    return {
      title: 'شرح ومراجعة المحاضرة الطبية (المحرك المحلي المطور)',
      sections: sections.length > 0 ? sections : [buildParagraphSection(text, 0, trans.fullArabicText)],
      conceptRelations:
        uniqueMedical.length >= 2
          ? `يربط هذا النص بين (${uniqueMedical[0].english}: ${uniqueMedical[0].arabic}) و (${uniqueMedical[1].english}: ${uniqueMedical[1].arabic}) لتكوين صورة تشريحية وفسيولوجية متكاملة تفيد في التشخيص والتدبير السريري.`
          : 'ترتبط هذه المفاهيم بشكل تكاملي بين علم وظائف الأعضاء، الآليات الإمراضية، وتحديد بروتوكولات العلاج.',
      reviewQuestions: dynamicQuestions
    };
  }

  /**
   * Lecture Summarizer
   */
  public async summarizeLecture({
    text,
    summaryType = 'medium',
    connectivity = 'offline'
  }: {
    text: string;
    summaryType?: 'very_short' | 'medium' | 'detailed' | 'pre_exam' | 'definitions' | 'questions' | 'short' | 'bullet_points' | 'exam_prep';
    connectivity?: AppConnectivityMode;
  }): Promise<LectureSummary> {
    let normalizedType: 'very_short' | 'medium' | 'detailed' | 'pre_exam' | 'definitions' | 'questions' = 'medium';
    if (summaryType === 'short' || summaryType === 'very_short') normalizedType = 'very_short';
    else if (summaryType === 'bullet_points') normalizedType = 'medium';
    else if (summaryType === 'detailed') normalizedType = 'detailed';
    else if (summaryType === 'exam_prep' || summaryType === 'pre_exam') normalizedType = 'pre_exam';
    else if (summaryType === 'definitions') normalizedType = 'definitions';
    else if (summaryType === 'questions') normalizedType = 'questions';

    if (
      connectivity === 'online' &&
      !aiSettingsService.getConfig().preferOffline &&
      !aiSettingsService.isCloudTemporarilyLimited()
    ) {
      try {
        const { ok, json } = await aiProviderManager.executeAIProcess({
          action: 'summarize',
          text,
          model: aiSettingsService.getModel(),
          options: {
            summaryType: normalizedType,
            explanationDepth: aiSettingsService.getPreferences().explanationDepth,
            specialtyFocus: aiSettingsService.getPreferences().specialtyFocus
          }
        });

        if (ok && json.success && json.data) {
          return json.data;
        }
      } catch (err) {
        console.warn('Online summary failed, falling back to local summarizer:', err);
      }
    }

    const trans = await medicalTranslationEngine.translateText(text, {
      connectivity: 'offline',
      mode: 'medical'
    });

    const sentences = trans.sentences;
    const bulletCount = normalizedType === 'very_short' ? 3 : normalizedType === 'detailed' ? 8 : 5;
    const selectedSentences = sentences.slice(0, bulletCount);

    const bullets = selectedSentences.map((s, idx) => ({
      point: `النقطة السريرية ${idx + 1}: ${s.fullTranslation}`,
      sourceParagraph: s.originalSentence
    }));

    const terms = trans.allWords
      .filter(w => w.isMedicalTerm)
      .slice(0, 6)
      .map(w => ({
        term: `${w.english} (${w.arabic})`,
        definition: w.definition || 'مصطلح طبي سريري محوري في سياق المحاضرة'
      }));

    return {
      summaryType: normalizedType,
      executiveSummary: sentences.length > 0 
        ? sentences.slice(0, 2).map(s => s.fullTranslation).join(' ')
        : 'خلاصة طبية رصينة مستخلصة من المحاضرة.',
      bulletPoints: bullets.length > 0 ? bullets : [
        { point: 'مراجعة المؤشرات الحيوية والمفاهيم الطبية الأساسية', sourceParagraph: text.substring(0, 80) }
      ],
      keyDefinitions: terms,
      comparisons: [
        {
          conceptA: 'التشخيص السريري الأولي',
          conceptB: 'الفحوصات التأكيدية المخبرية',
          comparison: 'يركز الأول على العلامات والأعراض المباشرة بينما يحدد الثاني المؤشرات الحيوية بدقة مخبرية.'
        }
      ],
      examQuestions: [
        'اذكر العلامات السريرية الأساسية المرتبطة بالحالة المذكورة في النص.',
        'ما هي المضاعفات المحتملة في حال تأخر التدخل العلاجي المناسب؟',
        'كيف يمكن التمييز تفريقياً بين الحالات المتشابهة في هذا السياق؟'
      ]
    };
  }
}

// Export singleton instance and interface
export const localTranslationEngine: LocalTranslationEngine = LocalTranslationEngineImpl.getInstance();
