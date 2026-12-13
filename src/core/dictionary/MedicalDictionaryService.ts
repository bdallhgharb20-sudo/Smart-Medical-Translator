/**
 * MedicalDictionaryService - خدمة قاموس حتّي الطبي الشامل
 * وحدة متخصصة ومستقلة تماماً لاستخدام قاموس حتي الطبي وقواعد المصطلحات السريرية محلياً دون إنترنت
 */

import { DictionaryTerm, MedicalDomain } from '../../types';
import { INITIAL_MEDICAL_DICTIONARY } from './medicalDictionaryData';
import { EXPANDED_MEDICAL_TERMS } from './expandedMedicalDictionary';
import { 
  HITTI_COMBINING_FORMS, 
  HITTI_ABBREVIATIONS, 
  HITTI_FUNCTION_WORDS 
} from './hittiMedicalData';
import { dictionaryIndexedDB } from '../storage/DictionaryIndexedDB';
import { fixMedicalTokenTypo } from '../translation/textCleaner';
import { OFFLINE_ACADEMIC_MEDICAL_GLOSSARY } from './offlineMedicalLexicon';
import { OFFLINE_EXPANDED_LEXICON, decomposeMedicalTerm } from '../translation/offlineLexicon';
import { COMPREHENSIVE_LEXICON_EXPANSION } from './comprehensiveLexiconExpansion';
import {
  OXFORD_COMPREHENSIVE_LEXICON,
  MATH_AND_SYMBOL_GLOSSARY,
  transliterateToArabicPronunciation
} from './oxfordComprehensiveLexicon';

export interface TermLookupResult {
  found: boolean;
  english: string;
  arabic: string;
  domain: string;
  definition?: string;
  isAbbreviation?: boolean;
  expansion?: string;
  isMorphological?: boolean;
  prefixMatch?: string;
  suffixMatch?: string;
  confidence: number; // 0 - 100
  needsReview?: boolean;
  source: 'hitti_direct' | 'hitti_abbreviation' | 'hitti_morphology' | 'hitti_compound' | 'grammar_function' | 'approximate';
}

export class MedicalDictionaryService {
  private static instance: MedicalDictionaryService;

  private termMap: Map<string, DictionaryTerm> = new Map();
  private compoundTerms: string[] = []; // sorted descending by word count
  private isLoaded: boolean = false;

  private constructor() {
    this.initializeDictionary();
  }

  public static getInstance(): MedicalDictionaryService {
    if (!MedicalDictionaryService.instance) {
      MedicalDictionaryService.instance = new MedicalDictionaryService();
    }
    return MedicalDictionaryService.instance;
  }

  /**
   * بناء الفهرس القاموسي المدمج من معجم حتّي وقواعد المصطلحات السريرية
   */
  private initializeDictionary() {
    const allSeed = [...INITIAL_MEDICAL_DICTIONARY, ...EXPANDED_MEDICAL_TERMS];
    for (const term of allSeed) {
      this.termMap.set(term.english.toLowerCase().trim(), term);
    }

    // بناء قائمة المصطلحات المركبة المرتبة بالأطول أولاً للكشف التلقائي
    this.compoundTerms = Array.from(this.termMap.keys())
      .filter(k => k.includes(' ') || k.includes('-'))
      .sort((a, b) => b.length - a.length);

    this.isLoaded = true;

    // استكمال المزامنة غير المتزامنة مع IndexedDB
    this.syncWithIndexedDB();
  }

  private async syncWithIndexedDB() {
    try {
      const ready = await dictionaryIndexedDB.initDB();
      if (ready) {
        const idbTerms = await dictionaryIndexedDB.getAllTerms();
        if (idbTerms && idbTerms.length > 0) {
          for (const t of idbTerms) {
            this.termMap.set(t.english.toLowerCase().trim(), t);
          }
        }
      }
    } catch (err) {
      console.warn('[MedicalDictionaryService] IndexedDB sync warning:', err);
    }
  }

  private lookupDirectAllSources(key: string): {
    arabic: string;
    domain: string;
    definition?: string;
    isAbbreviation?: boolean;
    expansion?: string;
    confidence: number;
    source: TermLookupResult['source'];
  } | null {
    if (!key) return null;

    const funcEntry = HITTI_FUNCTION_WORDS[key];
    if (funcEntry?.arabic && funcEntry.arabic.trim()) {
      return {
        arabic: funcEntry.arabic.trim(),
        domain: 'حروف وبناء لغوي',
        confidence: 100,
        source: 'grammar_function'
      };
    }

    const directMatch = this.termMap.get(key);
    if (directMatch?.arabic && directMatch.arabic.trim()) {
      return {
        arabic: directMatch.arabic.trim(),
        domain: directMatch.domain,
        definition: directMatch.definition,
        confidence: 95,
        source: 'hitti_direct'
      };
    }

    const offlineLexEntry = OFFLINE_ACADEMIC_MEDICAL_GLOSSARY[key];
    if (offlineLexEntry?.arabic && offlineLexEntry.arabic.trim()) {
      return {
        arabic: offlineLexEntry.arabic.trim(),
        domain: offlineLexEntry.domain,
        confidence: 94,
        source: 'hitti_direct'
      };
    }

    const expandedArabic = OFFLINE_EXPANDED_LEXICON[key];
    if (expandedArabic && expandedArabic.trim()) {
      return {
        arabic: expandedArabic.trim(),
        domain: 'طبي وأكاديمي',
        confidence: 92,
        source: 'hitti_direct'
      };
    }

    const compEntry = COMPREHENSIVE_LEXICON_EXPANSION[key];
    if (compEntry?.arabic && compEntry.arabic.trim()) {
      return {
        arabic: compEntry.arabic.trim(),
        domain: compEntry.domain,
        definition: compEntry.rootNote ? `الجذر اللغوي/اللاتيني: ${compEntry.rootNote}` : undefined,
        confidence: 93,
        source: 'hitti_direct'
      };
    }

    const oxfordEntry = OXFORD_COMPREHENSIVE_LEXICON[key];
    if (oxfordEntry?.arabic && oxfordEntry.arabic.trim()) {
      return {
        arabic: oxfordEntry.arabic.trim(),
        domain: oxfordEntry.domain,
        definition: oxfordEntry.definition,
        confidence: 94,
        source: 'hitti_direct'
      };
    }

    return null;
  }

  private generateStemCandidates(lower: string): string[] {
    const candidates: string[] = [];
    const add = (c: string) => {
      if (c && c.length >= 2 && c !== lower && !candidates.includes(c)) {
        candidates.push(c);
      }
    };

    // Possessives ('s, s')
    if (lower.endsWith("'s")) {
      add(lower.slice(0, -2));
    } else if (lower.endsWith("s'")) {
      add(lower.slice(0, -1));
      add(lower.slice(0, -2));
    }

    const base = lower.endsWith("'s") ? lower.slice(0, -2) : lower;
    if (base !== lower) add(base);

    // English plurals & verb inflections (including 4-letter -ed/-ing like 'used' -> 'use', 'died' -> 'die', 'using' -> 'use')
    if (base.endsWith('ies') && base.length > 4) add(`${base.slice(0, -3)}y`);
    if (base.endsWith('ied') && base.length > 4) add(`${base.slice(0, -3)}y`);
    if (base.endsWith('ves') && base.length > 4) {
      add(`${base.slice(0, -3)}f`);
      add(`${base.slice(0, -3)}fe`);
    }
    if (base.endsWith('es') && base.length >= 4) {
      add(base.slice(0, -2));
      add(base.slice(0, -1));
    }
    if (base.endsWith('s') && base.length > 2) add(base.slice(0, -1));

    if (base.endsWith('ed') && base.length >= 4) {
      const s2 = base.slice(0, -2);
      const s1 = base.slice(0, -1);
      add(s1);
      add(s2);
      if (s2.length >= 3 && s2[s2.length - 1] === s2[s2.length - 2]) {
        add(s2.slice(0, -1));
      }
    }

    if (base.endsWith('ing') && base.length >= 4) {
      const s3 = base.slice(0, -3);
      add(s3);
      add(`${s3}e`);
      if (s3.length >= 3 && s3[s3.length - 1] === s3[s3.length - 2]) {
        add(s3.slice(0, -1));
      }
    }

    if (base.endsWith('ly') && base.length > 4) {
      add(base.slice(0, -2));
      add(`${base.slice(0, -1)}e`);
      add(`${base.slice(0, -2)}le`);
      if (base.endsWith('ily')) add(`${base.slice(0, -3)}y`);
      if (base.endsWith('ally')) add(base.slice(0, -2));
      if (base.endsWith('ally')) add(base.slice(0, -4));
    }

    // English derivational morphology (nouns/adjectives/verbs)
    if (base.endsWith('ness') && base.length > 6) {
      const s = base.slice(0, -4);
      add(s);
      if (s.endsWith('i')) add(`${s.slice(0, -1)}y`);
    }
    if (base.endsWith('ment') && base.length > 6) add(base.slice(0, -4));
    if ((base.endsWith('ation') || base.endsWith('isation') || base.endsWith('ization')) && base.length > 7) {
      if (base.endsWith('ization')) add(`${base.slice(0, -7)}ize`);
      if (base.endsWith('isation')) add(`${base.slice(0, -7)}ise`);
      add(`${base.slice(0, -5)}e`);
      add(`${base.slice(0, -5)}ate`);
      add(base.slice(0, -5));
    }
    if (base.endsWith('tion') && base.length > 6) {
      add(`${base.slice(0, -4)}te`);
      add(`${base.slice(0, -4)}t`);
    }
    if (base.endsWith('ity') && base.length > 5) {
      add(base.slice(0, -3));
      add(`${base.slice(0, -3)}e`);
    }
    if ((base.endsWith('able') || base.endsWith('ible')) && base.length > 6) {
      const s = base.slice(0, -4);
      add(s);
      add(`${s}e`);
    }
    if (base.endsWith('est') && base.length > 5) {
      add(base.slice(0, -3));
      add(base.slice(0, -2));
    }
    if (base.endsWith('er') && base.length > 4) {
      add(base.slice(0, -2));
      add(base.slice(0, -1));
    }
    if (base.endsWith('ers') && base.length > 5) {
      add(base.slice(0, -3));
      add(base.slice(0, -2));
    }
    if (base.endsWith('ical') && base.length > 6) {
      add(base.slice(0, -2));
      add(`${base.slice(0, -4)}y`);
    }
    if (base.endsWith('al') && base.length > 5) {
      add(base.slice(0, -2));
      add(`${base.slice(0, -2)}e`);
    }
    if (base.endsWith('ive') && base.length > 5) {
      add(base.slice(0, -3));
      add(`${base.slice(0, -3)}e`);
    }
    if (base.endsWith('ful') && base.length > 5) add(base.slice(0, -3));
    if (base.endsWith('less') && base.length > 6) add(base.slice(0, -4));
    if (base.endsWith('ic') && base.length > 5) {
      add(`${base.slice(0, -2)}y`);
      add(`${base.slice(0, -2)}ia`);
      add(`${base.slice(0, -2)}ism`);
    }
    if (base.endsWith('ous') && base.length > 5) {
      add(base.slice(0, -3));
      add(`${base.slice(0, -3)}y`);
    }

    // Latin anatomical & medical plural/case inflections
    if (base.endsWith('ae') && base.length > 4) add(`${base.slice(0, -2)}a`);
    if (base.endsWith('i') && base.length > 4) add(`${base.slice(0, -1)}us`);
    if (base.endsWith('mina') && base.length > 6) add(`${base.slice(0, -4)}men`);
    if (base.endsWith('a') && base.length > 4) {
      add(`${base.slice(0, -1)}um`);
      add(`${base.slice(0, -1)}on`);
    }
    if (base.endsWith('ata') && base.length > 5) add(base.slice(0, -2));
    if (base.endsWith('ices') && base.length > 5) {
      add(`${base.slice(0, -4)}ex`);
      add(`${base.slice(0, -4)}ix`);
    }
    if (base.endsWith('es') && base.length > 4) add(`${base.slice(0, -2)}is`);

    return candidates;
  }

  /**
   * البحث عن مصطلح طبي أو اختصار أو سابقة/لاحقة مع معالجة صرفية دقيقة
   */
  public lookup(rawWord: string): TermLookupResult {
    const trimmedRaw = (rawWord || '').trim();
    if (trimmedRaw && MATH_AND_SYMBOL_GLOSSARY[trimmedRaw]) {
      return {
        found: true,
        english: trimmedRaw,
        arabic: MATH_AND_SYMBOL_GLOSSARY[trimmedRaw],
        domain: 'رموز ومعادلات رياضية',
        confidence: 100,
        source: 'grammar_function'
      };
    }

    const rawClean = trimmedRaw
      .replace(/[\u2018\u2019\u02BC]/g, "'")
      .replace(/^['"“‘(]+|[,'”’):;.?!]+$/g, '');
    if (!rawClean) {
      return {
        found: false,
        english: rawWord,
        arabic: rawWord,
        domain: 'عام',
        confidence: 0,
        needsReview: true,
        source: 'approximate'
      };
    }

    if (MATH_AND_SYMBOL_GLOSSARY[rawClean]) {
      return {
        found: true,
        english: rawClean,
        arabic: MATH_AND_SYMBOL_GLOSSARY[rawClean],
        domain: 'رموز ومعادلات رياضية',
        confidence: 100,
        source: 'grammar_function'
      };
    }

    const typoNormalized = fixMedicalTokenTypo(rawClean);
    const clean = rawClean; // الحفاظ التام على الكلمة الأصلية دون أي تعديل
    const rawLower = rawClean.toLowerCase().replace(/[\u2018\u2019\u02BC]/g, "'");
    const fallbackLower = (typoNormalized.cleanKey || rawLower).replace(/[\u2018\u2019\u02BC]/g, "'");
    const lower = fallbackLower;

    // 0. دعم البحث العكسي إذا كان الإدخال باللغة العربية
    if (/[\u0600-\u06FF]/.test(clean)) {
      for (const term of this.termMap.values()) {
        if (term.arabic === clean || term.arabic.includes(clean)) {
          return {
            found: true,
            english: term.english,
            arabic: term.arabic,
            domain: term.domain,
            definition: term.definition,
            confidence: 96,
            source: 'hitti_direct'
          };
        }
      }
    }

    // 1. فحص المختصرات الطبية السريرية (Hitti Abbreviations)
    const upper = clean.toUpperCase();
    if (HITTI_ABBREVIATIONS[upper] || HITTI_ABBREVIATIONS[clean]) {
      const abbr = HITTI_ABBREVIATIONS[upper] || HITTI_ABBREVIATIONS[clean];
      return {
        found: true,
        english: clean,
        arabic: abbr.arabic,
        definition: abbr.expansion,
        domain: abbr.domain,
        isAbbreviation: true,
        expansion: abbr.expansion,
        confidence: 98,
        source: 'hitti_abbreviation'
      };
    }

    // 2. المطابقة المباشرة في جميع المعاجم المحلية (حتّي الطبي + أكسفورد الشامل + الكلمات الوظيفية)
    const directAny =
      this.lookupDirectAllSources(rawLower) ||
      (fallbackLower !== rawLower ? this.lookupDirectAllSources(fallbackLower) : null);
    if (directAny) {
      return {
        found: true,
        english: clean,
        arabic: directAny.arabic,
        domain: directAny.domain,
        definition: directAny.definition,
        confidence: directAny.confidence,
        source: directAny.source
      };
    }

    // 3. فحص التصريفات الإنجليزية واللاتينية (الجمع، الأفعال، الظروف، حالات الملكية)
    const stemCandidates = this.generateStemCandidates(rawLower);
    if (fallbackLower !== rawLower) {
      for (const c of this.generateStemCandidates(fallbackLower)) {
        if (!stemCandidates.includes(c)) stemCandidates.push(c);
      }
    }
    for (const candidate of stemCandidates) {
      const candMatch = this.lookupDirectAllSources(candidate);
      if (candMatch) {
        return {
          found: true,
          english: clean,
          arabic: candMatch.arabic,
          domain: candMatch.domain,
          definition: candMatch.definition,
          confidence: Math.max(84, candMatch.confidence - 4),
          source: candMatch.source
        };
      }
    }

    // 4. التحليل الصرفي لجذور وسوابق ولواحق معجم حتّي (Greek / Latin Combining Forms)
    const morphBase = lower.endsWith("'s") ? lower.slice(0, -2) : lower;
    const morph = this.decomposeHittiMorphology(morphBase);
    if (morph) {
      return {
        found: true,
        english: clean,
        arabic: morph.arabic,
        domain: morph.domain,
        definition: morph.explanation,
        isMorphological: true,
        prefixMatch: morph.prefix,
        suffixMatch: morph.suffix,
        confidence: 88,
        source: 'hitti_morphology'
      };
    }

    const fallbackMorph = decomposeMedicalTerm(morphBase);
    if (fallbackMorph?.translated) {
      return {
        found: true,
        english: clean,
        arabic: fallbackMorph.translated,
        domain: 'مصطلح تركيبي',
        isMorphological: true,
        confidence: 85,
        source: 'hitti_morphology'
      };
    }

    // 4A. معالجة السوابق الإنتاجية الإنجليزية واللاتينية (non-, un-, re-, pre-, post-, sub-, hyper-, hypo-, anti-)
    const productivePrefixes: Array<[string, string]> = [
      ['non', 'غير'],
      ['un', 'غير'],
      ['dis', 'عدم'],
      ['anti', 'مضاد'],
      ['pre', 'قبل'],
      ['post', 'بعد'],
      ['re', 'إعادة'],
      ['sub', 'تحت'],
      ['hyper', 'فرط'],
      ['hypo', 'نقص'],
      ['inter', 'بين'],
      ['intra', 'داخل'],
      ['extra', 'خارج'],
      ['over', 'فرط'],
      ['under', 'نقص']
    ];
    for (const [pfx, pfxAr] of productivePrefixes) {
      if (morphBase.startsWith(pfx) && morphBase.length >= pfx.length + 4) {
        const rest = morphBase.slice(pfx.length);
        const restDirect =
          this.lookupDirectAllSources(rest) ||
          this.generateStemCandidates(rest).map(c => this.lookupDirectAllSources(c)).find(Boolean);
        if (restDirect?.arabic) {
          const conciseRest = restDirect.arabic.split('/')[0].split('،')[0].trim();
          return {
            found: true,
            english: clean,
            arabic: `${pfxAr} ${conciseRest}`,
            domain: restDirect.domain,
            definition: `سابقة (${pfx}-: ${pfxAr}) + (${rest}: ${conciseRest})`,
            isMorphological: true,
            prefixMatch: pfx,
            confidence: 84,
            source: 'hitti_morphology'
          };
        }
      }
    }

    // 4B. دعم الكلمات المركبة المفصولة بشرطة مائلة (مثل oral/written/computer) أو شرطة واصلة (مثل physician-led)
    if (clean.includes('/')) {
      const slashParts = clean.split('/').map(p => p.trim()).filter(Boolean);
      if (slashParts.length > 1) {
        const resolvedParts = slashParts.map(p => {
          const sub = this.lookup(p);
          return sub.found && sub.arabic && sub.arabic !== p
            ? sub.arabic.replace(/\s*\([^)]*\)/g, '').split('/')[0].split('،')[0].trim()
            : '';
        });
        if (resolvedParts.every(Boolean)) {
          return {
            found: true,
            english: clean,
            arabic: resolvedParts.join('/'),
            domain: 'مصطلح مركب',
            confidence: 86,
            source: 'hitti_compound'
          };
        }
      }
    }

    if (clean.includes('-')) {
      const hyphenParts = clean.split('-').map(p => p.trim()).filter(Boolean);
      if (hyphenParts.length > 1) {
        const resolvedParts = hyphenParts.map((p, idx) => {
          const lowP = p.toLowerCase();
          if (idx === 0 && lowP === 'non') return 'غير';
          if (idx === 0 && lowP === 'self') return 'ذاتي';
          if (idx === hyphenParts.length - 1 && lowP === 'only') return 'فقط';
          if (idx === hyphenParts.length - 1 && lowP === 'led') return 'بقيادة';
          if (idx === hyphenParts.length - 1 && lowP === 'based') return 'مبني على';
          const sub = this.lookup(p);
          return sub.found && sub.arabic && sub.arabic !== p
            ? sub.arabic.replace(/\s*\([^)]*\)/g, '').split('/')[0].split('،')[0].trim()
            : '';
        });
        if (resolvedParts.every(Boolean)) {
          // Invert English "<agent>-led" or "<goal>-centered" into natural Arabic if needed
          const joined =
            hyphenParts.length === 2 && hyphenParts[1].toLowerCase() === 'led'
              ? `${resolvedParts[1]} ${resolvedParts[0]}`
              : hyphenParts.length === 2 && hyphenParts[1].toLowerCase() === 'centered'
                ? `متمركز حول ${resolvedParts[0]}`
                : resolvedParts.join(' ');
          return {
            found: true,
            english: clean,
            arabic: joined,
            domain: 'مصطلح مركب',
            confidence: 86,
            source: 'hitti_compound'
          };
        }
      }
    }

    // 5. كلمة بدون معنى مؤكد: إرجاع الكلمة نظيفة للسماح بالتدقيق السحابي إن توفر
    return {
      found: false,
      english: clean,
      arabic: clean,
      domain: 'عام / علمي',
      confidence: 30,
      needsReview: true,
      source: 'approximate'
    };
  }

  /**
   * استخراج وتفكيك السوابق واللواحق اليونانية واللاتينية وفق منهج معجم حتّي
   */
  public decomposeHittiMorphology(word: string): { arabic: string; domain: string; explanation: string; prefix?: string; suffix?: string } | null {
    if (word.length < 5) return null;

    // فحص اللواحق الأكثر شيوعاً
    const suffixes: [string, string, string][] = [
      ['itis', 'التهاب', 'أمراض عامة'],
      ['ectomy', 'استئصال', 'جراحة'],
      ['otomy', 'بضع / شق', 'جراحة'],
      ['ostomy', 'مفاغرة / فغر', 'جراحة'],
      ['plasty', 'رأب / تصنيع', 'جراحة تجميلية وتقويمية'],
      ['megaly', 'ضخامة', 'أمراض باطنة'],
      ['pathy', 'اعتلال', 'أمراض عامة'],
      ['algia', 'ألم', 'أعراض سريرية'],
      ['dynia', 'وجع / ألم', 'أعراض سريرية'],
      ['sclerosis', 'تصلب', 'أمراض الأوعية والأنسجة'],
      ['malacia', 'تلين', 'علم الأنسجة'],
      ['stenosis', 'تضيق', 'أمراض الأوعية والمجاري'],
      ['ectasis', 'توسع', 'أمراض القصبات والأوعية'],
      ['ptosis', 'تدلي / هبوط', 'تشريح وسريريات'],
      ['rrhea', 'سيلان / إفراز', 'أعراض سريرية'],
      ['rrhagia', 'نزف دموي', 'أمراض الدم'],
      ['rrhaphy', 'رفو / خياطة', 'جراحة'],
      ['pexy', 'تثبيت جراحي', 'جراحة'],
      ['lysis', 'انحلال / تحلل', 'كيمياء حيوية'],
      ['genesis', 'تكوّن / نشوء', 'علم الأجنة والخلية'],
      ['trophy', 'نمو / تغذية', 'علم الأنسجة'],
      ['penia', 'قلة / نقص', 'أمراض الدم'],
      ['emia', 'في الدم', 'أمراض الدم'],
      ['uria', 'في البول / بيلة', 'المسالك البولية'],
      ['cele', 'قيلة / فتق', 'جراحة'],
      ['oma', 'ورم', 'علم الأورام'],
      ['scopy', 'تنظير', 'تشخيص وسريريات'],
      ['scope', 'منظار', 'أدوات طبية'],
      ['gram', 'مخطط', 'أجهزة وتشخيص'],
      ['graphy', 'تصوير', 'أشعة وتشخيص']
    ];

    const prefixes: [string, string, string][] = [
      ['cardio', 'القلب', 'القلب والأوعية'],
      ['neuro', 'الأعصاب', 'طب الأعصاب'],
      ['nephro', 'الكلية', 'الكلى'],
      ['hepato', 'الكبد', 'الجهاز الهضمي'],
      ['gastro', 'المعدة', 'الجهاز الهضمي'],
      ['entero', 'الأمعاء', 'الجهاز الهضمي'],
      ['broncho', 'القصبات', 'الجهاز التنفسي'],
      ['pulmo', 'الرئة', 'الجهاز التنفسي'],
      ['pneumo', 'الرئة / الهواء', 'الجهاز التنفسي'],
      ['osteo', 'العظم', 'العظام'],
      ['myo', 'العضلة', 'العضلات'],
      ['arthro', 'المفصل', 'المفاصل'],
      ['angio', 'الأوعية', 'الأوعية الدموية'],
      ['vaso', 'الأوعية', 'الأوعية'],
      ['ven', 'الوريد', 'الأوردة'],
      ['arterio', 'الشرايين', 'الشرايين'],
      ['cholecysto', 'المرارة', 'الجهاز الهضمي'],
      ['chole', 'الصفراء', 'الجهاز الهضمي'],
      ['colono', 'القولون', 'الجهاز الهضمي'],
      ['colo', 'القولون', 'الجهاز الهضمي'],
      ['recto', 'المستقيم', 'الجهاز الهضمي'],
      ['laparo', 'البطن', 'الجراحة'],
      ['cysto', 'المثانة', 'المسالك البولية'],
      ['uretero', 'الحالب', 'المسالك البولية'],
      ['urethro', 'الإحليل', 'المسالك البولية'],
      ['hystero', 'الرحم', 'النساء والتوليد'],
      ['salpingo', 'البوق / قناة فالوب', 'النساء والتوليد'],
      ['oophoro', 'المبيض', 'النساء والتوليد'],
      ['colpo', 'المهبل', 'النساء والتوليد'],
      ['thoraco', 'الصدر', 'الصدرية'],
      ['tracheo', 'الرغامي', 'الصدرية والأنف والأذن'],
      ['laryngo', 'الحنجرة', 'الأنف والأذن والحنجرة'],
      ['rhino', 'الأنف', 'الأنف والأذن'],
      ['oto', 'الأذن', 'الأذن'],
      ['ophthalmo', 'العين', 'العيون'],
      ['dermato', 'الجلد', 'الأمراض الجلدية'],
      ['dermo', 'الجلد', 'الأمراض الجلدية'],
      ['encephalo', 'الدماغ', 'الأعصاب'],
      ['meningo', 'السحايا', 'الأعصاب'],
      ['myelo', 'النخاع', 'الأعصاب والدم'],
      ['thrombo', 'الخثرة / الصفيحات', 'أمراض الدم'],
      ['leuko', 'الكريات البيض', 'أمراض الدم'],
      ['erythro', 'الكريات الحمر', 'أمراض الدم'],
      ['lympho', 'اللمف', 'المناعة واللمفويات'],
      ['spleno', 'الطحال', 'أمراض الدم'],
      ['adreno', 'الكظر', 'الغدد الصماء'],
      ['thyro', 'الغدة الدرقية', 'الغدد الصماء'],
      ['hyper', 'فرط / زيادة', 'أعراض باطنية'],
      ['hypo', 'نقص / هبوط', 'أعراض باطنية'],
      ['tachy', 'تسارع', 'أعراض سريرية'],
      ['brady', 'تباطؤ', 'أعراض سريرية'],
      ['dys', 'عسر / صعوبة', 'أعراض سريرية']
    ];

    for (const [pfx, pfxAr, pfxDomain] of prefixes) {
      const rootWithoutO = pfx.endsWith('o') ? pfx.slice(0, -1) : pfx;

      if (word.startsWith(pfx)) {
        const remainder = word.slice(pfx.length);
        for (const [sfx, sfxAr, sfxDomain] of suffixes) {
          if (remainder === sfx || remainder === 'o' + sfx) {
            return {
              arabic: `${sfxAr} ${pfxAr}`,
              domain: pfxDomain || sfxDomain,
              explanation: `مصطلح تركيبي معجمي: سابقة (${pfx}-: ${pfxAr}) مع لاحقة (-${sfx}: ${sfxAr})`,
              prefix: pfx,
              suffix: sfx
            };
          }
        }
      } else if (word.startsWith(rootWithoutO)) {
        const remainder = word.slice(rootWithoutO.length);
        for (const [sfx, sfxAr, sfxDomain] of suffixes) {
          if (remainder === sfx) {
            return {
              arabic: `${sfxAr} ${pfxAr}`,
              domain: pfxDomain || sfxDomain,
              explanation: `مصطلح تركيبي معجمي: جذر (${rootWithoutO}-: ${pfxAr}) مع لاحقة (-${sfx}: ${sfxAr})`,
              prefix: rootWithoutO,
              suffix: sfx
            };
          }
        }
      }
    }

    return null;
  }

  /**
   * استخراج جميع العبارات والمصطلحات الطبية المركبة من فقرة نصية
   */
  public extractCompoundMedicalTerms(text: string): { english: string; arabic: string; domain: string; startIndex: number; endIndex: number }[] {
    const results: { english: string; arabic: string; domain: string; startIndex: number; endIndex: number }[] = [];
    const lowerText = text.toLowerCase();

    for (const compound of this.compoundTerms) {
      let pos = lowerText.indexOf(compound);
      while (pos !== -1) {
        // التحقق من حدود الكلمة
        const before = pos === 0 ? ' ' : lowerText[pos - 1];
        const after = pos + compound.length >= lowerText.length ? ' ' : lowerText[pos + compound.length];
        const isWordBoundary = /[\s,.;:!?()"']/.test(before) && /[\s,.;:!?()"']/.test(after);

        if (isWordBoundary) {
          const entry = this.termMap.get(compound);
          if (entry) {
            results.push({
              english: text.slice(pos, pos + compound.length),
              arabic: entry.arabic,
              domain: entry.domain,
              startIndex: pos,
              endIndex: pos + compound.length
            });
          }
        }
        pos = lowerText.indexOf(compound, pos + 1);
      }
    }

    // إزالة التداخل مع الإبقاء على الأطول
    return results.sort((a, b) => (b.endIndex - b.startIndex) - (a.endIndex - a.startIndex));
  }

  public getTermsCount(): number {
    return this.termMap.size + Object.keys(OXFORD_COMPREHENSIVE_LEXICON).length;
  }

  public getPronunciationFallback(rawWord: string): string {
    return transliterateToArabicPronunciation(rawWord);
  }
}

export const medicalDictionaryService = MedicalDictionaryService.getInstance();
