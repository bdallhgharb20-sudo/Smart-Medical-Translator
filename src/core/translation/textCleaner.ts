/**
 * textCleaner.ts
 * وحدة تنظيف النصوص الطبية المستخرجة من PDF و OCR وتصحيح الأخطاء الإملائية الشائعة
 */

export const MEDICAL_TYPO_FIXES: Record<string, string> = {
  hylluronidase: 'hyaluronidase',
  hyalluronidase: 'hyaluronidase',
  nucluei: 'nuclei',
  nuclui: 'nuclei',
  nucleous: 'nucleus',
  fetilization: 'fertilization',
  fertilizaton: 'fertilization',
  spermatozon: 'spermatozoon',
  spermatoza: 'spermatozoa',
  chromosmes: 'chromosomes',
  chromosme: 'chromosome',
  endometral: 'endometrial',
  placentaal: 'placental',
  pellucdia: 'pellucida',
  pelucida: 'pellucida',
  fimbrae: 'fimbriae',
  fimbraie: 'fimbriae',
  ovulaton: 'ovulation',
  diamter: 'diameter',
  mebrane: 'membrane',
  membrne: 'membrane',
  peneteration: 'penetration',
  penetraton: 'penetration',
  zygot: 'zygote',
  decdua: 'decidua',
  pregnacy: 'pregnancy',
  pregnanacy: 'pregnancy',
  myocaridum: 'myocardium',
  trimeser: 'trimester',
  utreus: 'uterus',
  uterne: 'uterine',
  fallopain: 'fallopian',
  progesteron: 'progesterone'
};

/**
 * تنظيف النص المستخرج فقط من المحارف التحكمية غير المرئية وبقايا الواجهة
 * مع الحفاظ التام على النص الأصلي حرفياً بنسبة 100% (بما في ذلك < > = + - × ÷ والأرقام والمعادلات)
 */
export function cleanExtractedMedicalLines(rawText: string, sourceLang: 'en' | 'ar' = 'en'): string[] {
  if (!rawText || !rawText.trim()) return [];

  const noisePatterns: RegExp[] = [
    /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g,
    /أداة نكرة/gi,
    /<\s*DOC-[^>\n]*>/gi,
    /\[مراجعة:\s*[^\]]*\]/gi,
    /[\uFFFD\u25A0\u25A1\u25AF]/g
  ];

  let cleaned = rawText;
  for (const pattern of noisePatterns) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  return cleaned
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => {
      if (!line) return false;
      if (sourceLang === 'en') {
        return /[a-zA-Z0-9=+×÷−\-<>≤≥≠≈±%^√∑∞\u0600-\u06FF]/.test(line);
      }
      return /[\u0600-\u06FFa-zA-Z0-9=+×÷−\-<>≤≥≠≈±%^√∑∞]/.test(line);
    });
}

/**
 * إرجاع النص المنقى كسلسلة نصية تحافظ على فواصل الأسطر
 */
export function cleanExtractedMedicalText(rawText: string, sourceLang: 'en' | 'ar' = 'en'): string {
  return cleanExtractedMedicalLines(rawText, sourceLang).join('\n');
}

/**
 * التحقق من أن الرمز المستخرج من OCR كلمة إنجليزية أو طبية أو رمز رياضي حقيقي
 */
export function isPlausibleEnglishOrMedicalToken(rawWord: string): boolean {
  const w = (rawWord || '').trim().replace(/[\u2018\u2019\u02BC]/g, "'");
  if (!w || /^[_/\\|()\[\]{}]+$/.test(w)) return false;
  if (/^(<=|>=|!=|==|=>|->|<->|[=+×÷<>≤≥≠≈±%^√∑∞−])$/.test(w)) return true;
  const alphaOnly = w.replace(/[^A-Za-z]/g, '');
  if (alphaOnly.length < 2) return /^[aAIxX]$/.test(alphaOnly);
  if (/[_~^`|\\]/.test(w)) return false;
  // Reject unnatural consonant runs typical of Arabic-glyph OCR misreads
  if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(alphaOnly)) return false;
  if (!/[aeiouy]/i.test(alphaOnly) && alphaOnly.length > 4) return false;
  if (/[a-z][A-Z]/.test(alphaOnly) && !/^(HbA1c|IgG|IgM|mRNA|tRNA|rRNA|pH|mmHg|kDa)$/.test(alphaOnly)) {
    return false;
  }
  return true;
}

/**
 * تحليل مفتاح البحث الصرفي الاحتياطي في القاموس دون تغيير النص الأصلي المعروض إطلاقاً (displayWord = rawWord حرفياً)
 */
export function fixMedicalTokenTypo(rawWord: string): {
  displayWord: string;
  cleanKey: string;
  wasCorrected: boolean;
} {
  const normalizedForLookup = rawWord.replace(/[\u2018\u2019\u02BC]/g, "'");
  const match = normalizedForLookup.match(/^([^a-zA-Z0-9]*)([a-zA-Z0-9]+(?:[.\-'][a-zA-Z0-9]+)*)([^a-zA-Z0-9]*)$/);
  if (!match) {
    const fallbackKey = normalizedForLookup.toLowerCase().replace(/[^a-z0-9]/gi, '');
    const fixed = MEDICAL_TYPO_FIXES[fallbackKey];
    return {
      displayWord: rawWord,
      cleanKey: fixed || fallbackKey,
      wasCorrected: Boolean(fixed)
    };
  }

  const [, , core] = match;
  const lowerCore = core.toLowerCase();
  const corrected = MEDICAL_TYPO_FIXES[lowerCore];

  return {
    displayWord: rawWord,
    cleanKey: corrected || lowerCore,
    wasCorrected: Boolean(corrected)
  };
}
