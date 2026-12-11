/**
 * TranslationLayoutEngine - محرك توزيع وتنسيق الترجمة الذكي
 * 
 * يحل مشكلة تداخل الكلمات العربية على صفحات الملازم والمستندات والرسومات الطبية:
 * 1. كشف التداخل الهندسي المسبق (AABB Collision Detection).
 * 2. التوزيع الديناميكي في المساحات الفارغة وهوامش الصفحة.
 * 3. الحفاظ على الرسوم التوضيحية والجداول والنص الأصلي دون تغطيتها.
 * 4. رسم أسهم وخطوط إرشادية أنيقة وواضحة تصل بين الكلمة ومعناها.
 */

import { ImageAnnotationBox } from '../../types';

export interface BoundingBox {
  x: number;      // نسبة مئوية 0-100
  y: number;      // نسبة مئوية 0-100
  width: number;  // نسبة مئوية 0-100
  height: number; // نسبة مئوية 0-100
}

export interface LayoutWordInput {
  id: string;
  text: string;
  arabicText: string;
  box: BoundingBox;
  pixelBox?: BoundingBox;
  domain?: string;
  confidence?: number;
  explanation?: string;
  color?: string;
  needsReview?: boolean;
  isPhoneticFallback?: boolean;
}

export interface PlacedCallout {
  id: string;
  text: string;
  arabicText: string;
  domain?: string;
  confidence?: number;
  explanation?: string;
  color: string;
  needsReview?: boolean;
  isPhoneticFallback?: boolean;
  // موقع الكلمة الإنجليزية الأصلية
  wordBox: BoundingBox;
  pixelBox?: BoundingBox;
  anchorPoint: { x: number; y: number };
  // موقع بطاقة المعنى العربي المحسوب بدقة دون تداخل
  calloutBox: BoundingBox;
  // مركز البطاقة لربط السهم
  calloutCenter: { x: number; y: number };
  // هل يحتاج سهماً توضيحياً (إذا لم يكن ملاصقاً مباشرة للكلمة)
  needsLeaderLine: boolean;
  isMarginPlaced: boolean;
  displayStyle?: 'interlinear' | 'callout';
  fitsInOriginalGap?: boolean;
}

export interface LayoutOptions {
  pageWidth?: number;
  pageHeight?: number;
  preserveDiagramRegions?: BoundingBox[];
  collisionPadding?: number; // default 1.2%
  maxIterations?: number;    // default 25
  preferredPlacement?: 'auto' | 'margins' | 'under_word' | 'interlinear';
}

export class TranslationLayoutEngine {
  private static instance: TranslationLayoutEngine;

  private constructor() {}

  public static getInstance(): TranslationLayoutEngine {
    if (!TranslationLayoutEngine.instance) {
      TranslationLayoutEngine.instance = new TranslationLayoutEngine();
    }
    return TranslationLayoutEngine.instance;
  }

  /**
   * حساب التوزيع المتوازن الخالي من أي تداخل للكلمات والملاحظات
   */
  public computeCollisionFreeLayout(
    items: LayoutWordInput[],
    options: LayoutOptions = {}
  ): PlacedCallout[] {
    if (!items || items.length === 0) return [];

    const padding = options.collisionPadding ?? 1.2;
    const maxIterations = options.maxIterations ?? 30;
    const preferred = options.preferredPlacement || 'auto';
    const diagramRegions = options.preserveDiagramRegions || [];

    // 1. حساب أبعاد البطاقة التقديرية بناءً على طول النص العربي والفقرة مع حجز مساحة كافية
    const sortedItems = [...items].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
    const preparedCallouts: PlacedCallout[] = sortedItems.map((item, idx) => {
      const arabicLen = (item.arabicText || '').length;
      const explanationLen = (item.explanation || '').length;
      
      // حجز مساحة ديناميكية كافية ومناسبة لطول النص والشرح
      const cardWidth = Math.min(32, Math.max(12, arabicLen * 0.85 + 5));
      const cardHeight = Math.min(12, Math.max(3.8, 3.2 + Math.ceil(arabicLen / 35) * 1.8 + (explanationLen > 0 ? 2.5 : 0)));

      const anchorX = item.box.x + item.box.width / 2;
      const anchorY = item.box.y + item.box.height / 2;

      // تحديد الموضع الابتدائي الذكي في الهوامش أو تحت الكلمة مع ترك مساحة آمنة
      let initialX: number;
      let initialY: number;
      let needsLeader = true;
      let isMargin = false;

      if (preferred === 'under_word' || (preferred === 'auto' && item.box.height < 6 && arabicLen < 25)) {
        initialX = Math.max(2, Math.min(98 - cardWidth, anchorX - cardWidth / 2));
        initialY = Math.min(92 - cardHeight, item.box.y + item.box.height + 1.8);
        needsLeader = true;
      } else {
        // توزيع ذكي متوازن على الجانبين (يمين أو يسار النص الأصلي) لتفادي التداخل العمودي
        if (anchorX < 50) {
          initialX = Math.max(2, item.box.x - cardWidth - 2.5);
          isMargin = initialX < 15;
        } else {
          initialX = Math.min(98 - cardWidth, item.box.x + item.box.width + 2.5);
          isMargin = initialX > 75;
        }
        // ترتيب صفوف متدرجة لمنع تكدس البطاقات في نفس الارتفاع الأفقي
        const rowOffset = (idx % 4) * 2.2;
        initialY = Math.max(2, Math.min(90 - cardHeight, item.box.y + rowOffset));
      }

      return {
        id: item.id,
        text: item.text,
        arabicText: item.arabicText,
        domain: item.domain || 'طبي',
        confidence: item.confidence ?? 95,
        explanation: item.explanation,
        color: item.color || '#dc2626',
        wordBox: item.box,
        pixelBox: item.pixelBox,
        anchorPoint: { x: anchorX, y: anchorY },
        calloutBox: {
          x: initialX,
          y: initialY,
          width: cardWidth,
          height: cardHeight
        },
        calloutCenter: {
          x: initialX + cardWidth / 2,
          y: initialY + cardHeight / 2
        },
        needsLeaderLine: needsLeader,
        isMarginPlaced: isMargin,
        displayStyle: preferred === 'under_word' ? 'interlinear' : 'callout'
      };
    });

    // 2. خوارزمية فك التداخل التكرارية (Iterative Repulsive Relaxation)
    for (let iter = 0; iter < maxIterations; iter++) {
      let hasOverlap = false;

      for (let i = 0; i < preparedCallouts.length; i++) {
        const c1 = preparedCallouts[i];

        // التحقق من تداخل البطاقة مع الكلمة الأصلية نفسها (منع حجب الكلمة الإنجليزية)
        if (this.isAABBIntersecting(c1.calloutBox, c1.wordBox, 0.5)) {
          hasOverlap = true;
          // إزاحة البطاقة للأعلى أو الأسفل
          if (c1.calloutBox.y < c1.wordBox.y) {
            c1.calloutBox.y = Math.max(1, c1.wordBox.y - c1.calloutBox.height - 1.2);
          } else {
            c1.calloutBox.y = Math.min(94, c1.wordBox.y + c1.wordBox.height + 1.2);
          }
          c1.needsLeaderLine = true;
        }

        // التحقق من تداخل البطاقة مع المناطق المحمية (الرسومات والجداول)
        for (const diag of diagramRegions) {
          if (this.isAABBIntersecting(c1.calloutBox, diag, 1.0)) {
            hasOverlap = true;
            // دفع البطاقة خارج الرسم نحو الهامش الأقرب
            if (c1.anchorPoint.x < 50) {
              c1.calloutBox.x = Math.max(1.5, Math.min(c1.calloutBox.x, diag.x - c1.calloutBox.width - 2));
            } else {
              c1.calloutBox.x = Math.min(98 - c1.calloutBox.width, Math.max(c1.calloutBox.x, diag.x + diag.width + 2));
            }
            c1.needsLeaderLine = true;
          }
        }

        // التحقق من تداخل البطاقات مع بعضها البعض
        for (let j = i + 1; j < preparedCallouts.length; j++) {
          const c2 = preparedCallouts[j];

          if (this.isAABBIntersecting(c1.calloutBox, c2.calloutBox, padding)) {
            hasOverlap = true;

            // حساب متجه الإزاحة الفاصل
            const center1X = c1.calloutBox.x + c1.calloutBox.width / 2;
            const center1Y = c1.calloutBox.y + c1.calloutBox.height / 2;
            const center2X = c2.calloutBox.x + c2.calloutBox.width / 2;
            const center2Y = c2.calloutBox.y + c2.calloutBox.height / 2;

            const deltaX = center2X - center1X;
            const deltaY = center2Y - center1Y;

            // إعطاء أولوية للفصل الرأسي (أكثر ملاءمة للقراءة الطبية)
            if (Math.abs(deltaY) < 0.01) {
              c1.calloutBox.y = Math.max(1, c1.calloutBox.y - 2);
              c2.calloutBox.y = Math.min(94, c2.calloutBox.y + 2);
            } else if (Math.abs(deltaY) < (c1.calloutBox.height + c2.calloutBox.height) / 2 + padding) {
              const shiftY = ((c1.calloutBox.height + c2.calloutBox.height) / 2 + padding - Math.abs(deltaY)) * 0.55;
              if (deltaY > 0) {
                c1.calloutBox.y = Math.max(1, c1.calloutBox.y - shiftY);
                c2.calloutBox.y = Math.min(94, c2.calloutBox.y + shiftY);
              } else {
                c1.calloutBox.y = Math.min(94, c1.calloutBox.y + shiftY);
                c2.calloutBox.y = Math.max(1, c2.calloutBox.y - shiftY);
              }
            }

            // فصل أفقي خفيف إن لزم
            if (Math.abs(deltaX) < (c1.calloutBox.width + c2.calloutBox.width) / 2 + padding) {
              const shiftX = ((c1.calloutBox.width + c2.calloutBox.width) / 2 + padding - Math.abs(deltaX)) * 0.35;
              if (deltaX > 0) {
                c1.calloutBox.x = Math.max(1, c1.calloutBox.x - shiftX);
                c2.calloutBox.x = Math.min(98 - c2.calloutBox.width, c2.calloutBox.x + shiftX);
              } else {
                c1.calloutBox.x = Math.min(98 - c1.calloutBox.width, c1.calloutBox.x + shiftX);
                c2.calloutBox.x = Math.max(1, c2.calloutBox.x - shiftX);
              }
            }

            c1.needsLeaderLine = true;
            c2.needsLeaderLine = true;
          }
        }
      }

      // إذا لم يعد هناك تداخل، نوقف التكرارات مبكراً
      if (!hasOverlap) break;
    }

    // 2.5 ضمان خروج جميع البطاقات بالكامل من مساحات الرسومات والمخططات المحمية
    for (const diag of diagramRegions) {
      for (const c of preparedCallouts) {
        if (this.isAABBIntersecting(c.calloutBox, diag, 0.2)) {
          const distLeft = Math.abs((c.calloutBox.x + c.calloutBox.width) - diag.x);
          const distRight = Math.abs((diag.x + diag.width) - c.calloutBox.x);
          const distTop = Math.abs((c.calloutBox.y + c.calloutBox.height) - diag.y);
          const distBottom = Math.abs((diag.y + diag.height) - c.calloutBox.y);

          const minDist = Math.min(distLeft, distRight, distTop, distBottom);

          if (minDist === distLeft) {
            c.calloutBox.x = Math.max(1, diag.x - c.calloutBox.width - padding);
          } else if (minDist === distRight) {
            c.calloutBox.x = Math.min(98 - c.calloutBox.width, diag.x + diag.width + padding);
          } else if (minDist === distTop) {
            c.calloutBox.y = Math.max(1, diag.y - c.calloutBox.height - padding);
          } else {
            c.calloutBox.y = Math.min(94 - c.calloutBox.height, diag.y + diag.height + padding);
          }
          c.needsLeaderLine = true;
        }
      }
    }

    // 3. تحديث المراكز ونقاط الوصل وتثبيت الحدود
    preparedCallouts.forEach(c => {
      c.calloutBox.x = Math.max(1, Math.min(98 - c.calloutBox.width, c.calloutBox.x));
      c.calloutBox.y = Math.max(1, Math.min(94 - c.calloutBox.height, c.calloutBox.y));

      c.calloutCenter = {
        x: c.calloutBox.x + c.calloutBox.width / 2,
        y: c.calloutBox.y + c.calloutBox.height / 2
      };

      // إذا كانت المسافة بين مركز البطاقة ومركز الكلمة صغيرة جداً، لا نحتاج لخط مشوش
      const dist = Math.hypot(c.calloutCenter.x - c.anchorPoint.x, c.calloutCenter.y - c.anchorPoint.y);
      if (dist < 4.0 && !c.needsLeaderLine) {
        c.needsLeaderLine = false;
      } else {
        c.needsLeaderLine = true;
      }
    });

    return preparedCallouts;
  }

  /**
   * حساب طبقة الترجمة السطرية الحمراء (Interlinear Red-Under-Word Layer)
   * يثبّت الترجمة العربية باللون الأحمر (#FF0000) أسفل كل كلمة إنجليزية مباشرة وفق إحداثياتها الدقيقة
   * مع إزاحة أفقية لطيفة عند التقارب الشديد لمنع التداخل ودون تغطية الكلمة الإنجليزية الأصلية.
   */
  public computeInterlinearLayout(
    items: LayoutWordInput[],
    options: LayoutOptions = {}
  ): PlacedCallout[] {
    if (!items || items.length === 0) return [];

    const padding = options.collisionPadding ?? 0.6;
    const sortedItems = [...items].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
    const allWordBoxes = sortedItems.map(it => it.box);

    // Group words into horizontal lines first to inspect real inter-line clearance
    interface WordRowCluster {
      minTop: number;
      maxBottom: number;
      avgHeight: number;
      indices: number[];
    }
    const wordRows: WordRowCluster[] = [];
    sortedItems.forEach((it, idx) => {
      const cy = it.box.y + it.box.height / 2;
      const found = wordRows.find(r => {
        const rCy = (r.minTop + r.maxBottom) / 2;
        return Math.abs(cy - rCy) <= Math.max(0.9, r.avgHeight * 0.65, it.box.height * 0.65);
      });
      if (found) {
        found.indices.push(idx);
        found.minTop = Math.min(found.minTop, it.box.y);
        found.maxBottom = Math.max(found.maxBottom, it.box.y + it.box.height);
        found.avgHeight = (found.avgHeight * (found.indices.length - 1) + it.box.height) / found.indices.length;
      } else {
        wordRows.push({
          minTop: it.box.y,
          maxBottom: it.box.y + it.box.height,
          avgHeight: it.box.height,
          indices: [idx]
        });
      }
    });
    wordRows.sort((a, b) => a.minTop - b.minTop);

    const availableGapByItem = new Map<number, number>();
    wordRows.forEach((row, rIdx) => {
      const nextRowTop = rIdx + 1 < wordRows.length ? wordRows[rIdx + 1].minTop : 99.0;
      const gapPct = Math.max(0, nextRowTop - row.maxBottom);
      for (const itemIdx of row.indices) {
        availableGapByItem.set(itemIdx, gapPct);
      }
    });

    const callouts: PlacedCallout[] = sortedItems.map((item, idx) => {
      const arabicLen = (item.arabicText || '').length;
      const availGapPct = availableGapByItem.get(idx) ?? 2.5;
      // Overlay height MUST stay strictly smaller than original word height AND strictly fit inside vertical inter-line gap
      const maxAllowedH = Math.min(item.box.height * 0.78, Math.max(0.55, availGapPct * 0.78));
      const boxHeight = Math.min(2.6, Math.max(0.75, maxAllowedH));
      const boxWidth = Math.min(34, Math.max(2.0, arabicLen * 0.65 + 0.9));

      const anchorX = item.box.x + item.box.width / 2;
      const anchorY = item.box.y + item.box.height;

      const initialX = Math.max(0.4, Math.min(99.5 - boxWidth, anchorX - boxWidth / 2));
      const gapBelowWord = Math.max(0.18, Math.min(0.45, availGapPct * 0.14));
      const initialY = Math.min(98.0 - boxHeight, item.box.y + item.box.height + gapBelowWord);

      const hasSafeVerticalRoom =
        availGapPct >= Math.max(1.25, item.box.height * 0.62) &&
        initialY + boxHeight <= item.box.y + item.box.height + availGapPct - 0.15;

      return {
        id: item.id,
        text: item.text,
        arabicText: item.arabicText,
        domain: item.domain || 'طبي',
        confidence: item.confidence ?? 95,
        explanation: item.explanation,
        color: item.color || '#FF0000',
        needsReview: item.needsReview,
        isPhoneticFallback: item.isPhoneticFallback,
        wordBox: item.box,
        pixelBox: item.pixelBox,
        anchorPoint: { x: anchorX, y: anchorY },
        calloutBox: {
          x: initialX,
          y: initialY,
          width: boxWidth,
          height: boxHeight
        },
        calloutCenter: {
          x: initialX + boxWidth / 2,
          y: initialY + boxHeight / 2
        },
        needsLeaderLine: false,
        isMarginPlaced: false,
        displayStyle: 'interlinear',
        fitsInOriginalGap: hasSafeVerticalRoom
      };
    });

    // تجميع الكلمات حسب السطر وإزالة أي تداخل أفقي بالكامل بتمرير مسح ثنائي الاتجاه
    const rows: PlacedCallout[][] = [];
    for (const c of callouts) {
      const targetRow = rows.find(r => Math.abs(r[0].calloutBox.y - c.calloutBox.y) <= 1.2);
      if (targetRow) {
        targetRow.push(c);
      } else {
        rows.push([c]);
      }
    }

    for (const row of rows) {
      row.sort((a, b) => a.anchorPoint.x - b.anchorPoint.x);

      // تمرير من اليسار لليمين لضمان مسافة أمان بين كل كلمتين متجاورتين
      for (let i = 1; i < row.length; i++) {
        const prev = row[i - 1];
        const curr = row[i];
        const minCurrX = prev.calloutBox.x + prev.calloutBox.width + padding;
        if (curr.calloutBox.x < minCurrX) {
          curr.calloutBox.x = minCurrX;
        }
      }

      // تمرير عكسي إذا تجاوزت آخر كلمة في السطر الحافة اليمنى للصفحة
      if (row.length > 0) {
        const last = row[row.length - 1];
        const maxLastX = 99.5 - last.calloutBox.width;
        if (last.calloutBox.x > maxLastX) {
          last.calloutBox.x = Math.max(0.4, maxLastX);
          for (let i = row.length - 2; i >= 0; i--) {
            const next = row[i + 1];
            const curr = row[i];
            const maxCurrX = next.calloutBox.x - padding - curr.calloutBox.width;
            if (curr.calloutBox.x > maxCurrX) {
              curr.calloutBox.x = Math.max(0.4, maxCurrX);
            }
          }
        }
      }
    }

    // Strict 2D AABB guard against ALL English word boxes + neighboring Arabic boxes on fixed overlays
    for (let i = 0; i < callouts.length; i++) {
      const c = callouts[i];
      if (c.fitsInOriginalGap) {
        for (const wb of allWordBoxes) {
          if (this.isAABBIntersecting(c.calloutBox, wb, 0.08)) {
            c.fitsInOriginalGap = false;
            break;
          }
        }
      }
      if (c.fitsInOriginalGap) {
        for (let j = 0; j < i; j++) {
          const prev = callouts[j];
          if (prev.fitsInOriginalGap && this.isAABBIntersecting(c.calloutBox, prev.calloutBox, 0.05)) {
            c.fitsInOriginalGap = false;
            break;
          }
        }
      }
      c.calloutCenter = {
        x: c.calloutBox.x + c.calloutBox.width / 2,
        y: c.calloutBox.y + c.calloutBox.height / 2
      };
      c.needsLeaderLine = false;
    }

    return callouts;
  }

  /**
   * تحويل النتائج إلى تنسيق ImageAnnotationBox المتوافق مع واجهات التطبيق
   */
  public toImageAnnotationBoxes(placed: PlacedCallout[]): ImageAnnotationBox[] {
    return placed.map(p => ({
      id: p.id,
      text: p.text,
      arabicText: p.arabicText,
      box: p.wordBox,
      pixelBox: p.pixelBox,
      calloutPos: {
        x: p.calloutCenter.x,
        y: p.calloutCenter.y
      },
      domain: p.domain,
      color: p.color,
      visible: true,
      confidence: p.confidence,
      explanation: p.explanation,
      displayStyle: p.displayStyle || 'callout',
      needsLeaderLine: p.needsLeaderLine,
      fitsInOriginalGap: p.fitsInOriginalGap,
      needsReview: p.needsReview,
      isPhoneticFallback: p.isPhoneticFallback
    }));
  }

  /**
   * كشف تداخل صندوقين متوازيين مع المحاور (Axis-Aligned Bounding Box Intersection)
   */
  private isAABBIntersecting(b1: BoundingBox, b2: BoundingBox, pad: number = 0): boolean {
    return (
      b1.x - pad < b2.x + b2.width + pad &&
      b1.x + b1.width + pad > b2.x - pad &&
      b1.y - pad < b2.y + b2.height + pad &&
      b1.y + b1.height + pad > b2.y - pad
    );
  }
}

export const translationLayoutEngine = TranslationLayoutEngine.getInstance();
