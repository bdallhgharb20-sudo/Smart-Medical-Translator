/**
 * Core type definitions for Smart Medical Translator
 * المترجم الطبي الذكي
 */

export type StandardMedicalDomain =
  | 'علم الأجنة' // Embryology
  | 'التشريح' // Anatomy
  | 'علم وظائف الأعضاء' // Physiology
  | 'علم الأنسجة' // Histology
  | 'علم الأمراض' // Pathology
  | 'الأحياء الدقيقة' // Microbiology
  | 'الكيمياء الحيوية' // Biochemistry
  | 'أمراض الدم' // Hematology
  | 'علم المناعة' // Immunology
  | 'الطفيليات' // Parasitology
  | 'المختبرات الطبية' // Clinical Labs
  | 'الأدوية' // Pharmacology
  | 'التمريض' // Nursing
  | 'طب الأسنان' // Dentistry
  | 'الصحة العامة' // Public Health
  | 'الباطنة والطب السريري' // Internal Medicine
  | 'الجراحة العامة' // General Surgery
  | 'طب الأطفال' // Pediatrics
  | 'النساء والتوليد' // Obstetrics & Gynecology
  | 'طب الطوارئ والعناية المركزة' // Emergency & ICU
  | 'الأشعة والتصوير الطبي' // Radiology & Imaging
  | 'الأمراض الجلدية' // Dermatology
  | 'طب وجراحة العيون' // Ophthalmology
  | 'العظام والكسور' // Orthopedics
  | 'الطب النفسي والعلوم السلوكية' // Psychiatry
  | 'الأنف والأذن والحنجرة'; // ENT

export type MedicalDomain = StandardMedicalDomain | (string & {});

export interface DictionaryTerm {
  id: string;
  english: string;
  arabic: string;
  definition: string;
  domain: MedicalDomain;
  abbreviations?: string[];
  synonyms?: string[];
  examples?: string[];
  source?: string;
  isFavorite?: boolean;
}

export type DeviceTier = 'tier1_low' | 'tier2_mid' | 'tier3_high';

export type PerformanceMode = 'power_saver' | 'balanced' | 'high_performance';

export interface DeviceProfile {
  tier: DeviceTier;
  tierName: string;
  ramGB: number;
  cpuCores: number;
  hardwareAcceleration: boolean;
  performanceMode: PerformanceMode;
  maxBatchPages: number;
  maxImageDimension: number;
  allowHeavyLocalAI: boolean;
  ocrDownscaleFactor: number;
}

export type TranslationMode = 'medical' | 'academic' | 'general';
export type AppConnectivityMode = 'offline' | 'online';

export interface ExtractedTerm {
  term: string;
  arabic: string;
  definition?: string;
  domain?: string;
}

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  sourceLang: 'en' | 'ar';
  targetLang: 'ar' | 'en';
  mode: TranslationMode;
  extractedTerms: ExtractedTerm[];
  sourceEngine: 'offline_engine' | 'online_gemini';
  notes?: string;
  timestamp: number;
}

export interface WordBreakdownToken {
  english: string;
  arabic: string;
  partOfSpeech?: string;
  isMedicalTerm?: boolean;
  needsReview?: boolean;
  isPhoneticFallback?: boolean;
  note?: string;
  lineIndex?: number;
}

export interface WordByWordBreakdown {
  originalSentence: string;
  fullTranslation: string;
  words: WordBreakdownToken[];
  explanation: string;
  keyTerms: { term: string; arabic: string; field: string }[];
}

export interface ImageAnnotationBox {
  id: string;
  text: string;
  arabicText: string;
  box: {
    x: number; // percentage (0-100) or pixel
    y: number;
    width: number;
    height: number;
  };
  calloutPos: {
    x: number;
    y: number;
  };
  domain?: string;
  color?: string;
  visible?: boolean;
  confidence?: number;
  explanation?: string;
  needsReview?: boolean;
  isPhoneticFallback?: boolean;
  displayStyle?: 'interlinear' | 'callout';
  needsLeaderLine?: boolean;
  fitsInOriginalGap?: boolean;
  pixelBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface LectureSection {
  id: string;
  heading: string;
  originalSnippet: string;
  translation: string;
  explanation: string;
  examples: string[];
  keyTerms: string[];
}

export interface ReviewQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface LectureExplanation {
  title: string;
  sections: LectureSection[];
  conceptRelations: string;
  reviewQuestions: ReviewQuestion[];
}

export interface SummaryBullet {
  point: string;
  sourceParagraph?: string;
}

export interface KeyDefinition {
  term: string;
  definition: string;
}

export interface ConceptComparison {
  conceptA: string;
  conceptB: string;
  comparison: string;
}

export interface LectureSummary {
  summaryType: 'very_short' | 'medium' | 'detailed' | 'pre_exam' | 'definitions' | 'questions';
  executiveSummary: string;
  bulletPoints: SummaryBullet[];
  keyDefinitions: KeyDefinition[];
  comparisons?: ConceptComparison[];
  examQuestions?: string[];
}

export interface DocumentSplitPart {
  id: string;
  title: string;
  pageRange: string;
  wordCount: number;
  status: 'pending' | 'translating' | 'completed';
  contentPreview: string;
  content?: string;
  pages?: number[];
}

export interface LibraryItem {
  id: string;
  title: string;
  type: 'pdf' | 'docx' | 'image' | 'text' | 'lecture';
  dateAdded: string;
  pageCount?: number;
  sourceLang: 'en' | 'ar';
  status: 'new' | 'in_progress' | 'completed';
  progressPercent: number;
  category: string;
  originalContent?: string;
  translatedContent?: string;
  imageAnnotations?: ImageAnnotationBox[];
  imageUrl?: string;
  summary?: string;
  isFavorite: boolean;
}
