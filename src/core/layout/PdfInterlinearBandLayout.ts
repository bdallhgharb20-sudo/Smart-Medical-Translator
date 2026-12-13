import { ImageAnnotationBox } from '../../types';
import { memoryManager } from '../device/MemoryManager';

export interface LineAnnotationCluster {
  rowIndex: number;
  topPct: number;
  bottomPct: number;
  avgHeightPct: number;
  items: ImageAnnotationBox[];
}

export interface PageHorizontalBandSlice {
  bandIndex: number;
  srcY: number;
  srcEndY: number;
  srcHeight: number;
  natWidth: number;
  natHeight: number;
  sliceDataUrl?: string;
  isProtectedRegion: boolean;
  /** Words belonging to this vertical slice, sorted left-to-right */
  items: ImageAnnotationBox[];
  /** Average original English word height in page % */
  avgWordHeightPct: number;
}

export interface PackedArabicSlot {
  ann: ImageAnnotationBox;
  displayText: string;
  isPhonetic: boolean;
  anchorXPct: number;
  centerXPct: number;
  widthPct: number;
  subRow: number;
}

export interface BandArabicLayoutResult {
  effectiveFontPx: number;
  subRowHeightPx: number;
  subRowsCount: number;
  totalBandHeightPx: number;
  slots: PackedArabicSlot[];
}

/**
 * Computes whether a fixed bitmap overlay cannot fit without overlapping original English lines.
 */
export function hasDenseLineOverlapRisk(annotations: ImageAnnotationBox[]): boolean {
  if (!annotations || annotations.length === 0) return false;
  const interlinear = annotations.filter(
    (a) => a.visible !== false && (a.displayStyle === 'interlinear' || !a.needsLeaderLine)
  );
  if (interlinear.length === 0) return false;
  if (interlinear.some((a) => a.fitsInOriginalGap === false)) return true;

  const lines = clusterAnnotationsIntoLines(interlinear);
  if (lines.length >= 6) {
    let tightGaps = 0;
    for (let i = 0; i < lines.length - 1; i++) {
      const gap = lines[i + 1].topPct - lines[i].bottomPct;
      if (gap < Math.max(1.8, lines[i].avgHeightPct * 0.9)) {
        tightGaps++;
      }
    }
    if (tightGaps > 0) return true;
  }
  return interlinear.length >= 14;
}

/**
 * Groups visible word annotations into horizontal reading lines sorted top-to-bottom.
 */
export function clusterAnnotationsIntoLines(annotations: ImageAnnotationBox[]): LineAnnotationCluster[] {
  const valid = (annotations || []).filter((ann) => {
    if (ann.visible === false) return false;
    const gloss = (ann.arabicText || '').trim();
    if (!gloss) return false;
    if (gloss === ann.text.trim() && !ann.isPhoneticFallback && !ann.needsReview) return false;
    return true;
  });

  if (valid.length === 0) return [];
  const sorted = [...valid].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);

  const clusters: LineAnnotationCluster[] = [];
  for (const ann of sorted) {
    const cy = ann.box.y + ann.box.height / 2;
    const match = clusters.find((c) => {
      const cCy = (c.topPct + c.bottomPct) / 2;
      return Math.abs(cy - cCy) <= Math.max(0.85, c.avgHeightPct * 0.65, ann.box.height * 0.65);
    });
    if (match) {
      match.items.push(ann);
      match.topPct = Math.min(match.topPct, ann.box.y);
      match.bottomPct = Math.max(match.bottomPct, ann.box.y + ann.box.height);
      match.avgHeightPct =
        (match.avgHeightPct * (match.items.length - 1) + ann.box.height) / match.items.length;
    } else {
      clusters.push({
        rowIndex: clusters.length,
        topPct: ann.box.y,
        bottomPct: ann.box.y + ann.box.height,
        avgHeightPct: ann.box.height,
        items: [ann]
      });
    }
  }

  clusters.sort((a, b) => a.topPct - b.topPct);
  clusters.forEach((c, idx) => {
    c.rowIndex = idx;
    c.items.sort((a, b) => a.box.x - b.box.x);
  });

  return clusters;
}

/**
 * Pure helper to determine whether a horizontal pixel scanline (luminance values 0..255)
 * represents clean background / tinted slide whitespace vs dark text/diagram strokes.
 */
export function evaluateScanlineCutSafety(lums: ArrayLike<number>): {
  inkRatio: number;
  edgeRatio: number;
  isCleanCut: boolean;
} {
  const n = lums.length;
  if (n === 0) return { inkRatio: 0, edgeRatio: 0, isCleanCut: true };

  // Estimate row background luminance via 80th percentile brightness so tinted/gradient slide headers work cleanly
  const sorted = Array.from({ length: n }, (_, i) => lums[i]).sort((a, b) => a - b);
  const bgLum = sorted[Math.min(n - 1, Math.floor(n * 0.82))];

  let strokeCount = 0;
  let edgeCount = 0;
  let prev = lums[0];

  for (let i = 0; i < n; i++) {
    const lum = lums[i];
    const diffFromBg = bgLum - lum;
    const stepDelta = Math.abs(lum - prev);
    prev = lum;

    if (stepDelta > 30) {
      edgeCount++;
    }
    // Count foreground stroke only when meaningfully darker than local slide background or crisp dark ink
    if (diffFromBg > 34 || (lum < 155 && stepDelta > 18)) {
      strokeCount++;
    }
  }

  const inkRatio = strokeCount / n;
  const edgeRatio = edgeCount / n;
  const isCleanCut = inkRatio <= 0.045 && edgeRatio <= 0.05;
  return { inkRatio, edgeRatio, isCleanCut };
}

/**
 * Finds the safest horizontal cut pixel Y inside [minY, maxY] where background pixels are cleanest
 * (supporting both white pages and tinted/gradient PowerPoint slides) and unbroken diagrams are NOT intersected.
 */
function findSafestHorizontalCutPx(
  ctx: CanvasRenderingContext2D,
  width: number,
  minY: number,
  maxY: number
): { cutY: number; isCleanBlankCut: boolean } {
  const low = Math.max(0, Math.floor(minY));
  const high = Math.max(low + 1, Math.ceil(maxY));
  const midY = Math.round((low + high) / 2);
  if (high <= low + 1 || width <= 0) {
    return { cutY: midY, isCleanBlankCut: true };
  }

  try {
    const spanH = high - low;
    // Sample central 84% horizontally so left vertical margin lines/bullets or right slide card borders do not block row cuts
    const xStart = Math.round(width * 0.08);
    const sampleW = Math.max(10, Math.round(width * 0.84));
    const imgData = ctx.getImageData(xStart, low, sampleW, spanH).data;
    const stepX = Math.max(1, Math.floor(sampleW / 180));
    const sampleLen = Math.ceil(sampleW / stepX);
    const rowLums = new Float32Array(sampleLen);

    let bestY = midY;
    let bestScore = Infinity;
    let bestIsClean = false;
    let bestMidDist = Infinity;

    for (let dy = 0; dy < spanH; dy++) {
      const rowOffset = dy * sampleW * 4;
      let sIdx = 0;
      for (let dx = 0; dx < sampleW; dx += stepX) {
        const idx = rowOffset + dx * 4;
        rowLums[sIdx++] = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
      }
      const metrics = evaluateScanlineCutSafety(rowLums.subarray(0, sIdx));
      const score = metrics.inkRatio + metrics.edgeRatio * 0.7;
      const absY = low + dy;
      const distMid = Math.abs(absY - midY);

      if (
        (metrics.isCleanCut && !bestIsClean) ||
        (metrics.isCleanCut === bestIsClean &&
          (score < bestScore - 0.008 || (Math.abs(score - bestScore) <= 0.008 && distMid < bestMidDist)))
      ) {
        bestScore = score;
        bestIsClean = metrics.isCleanCut;
        bestY = absY;
        bestMidDist = distMid;
      }
    }

    return { cutY: bestIsClean ? bestY : midY, isCleanBlankCut: bestIsClean };
  } catch {
    return { cutY: midY, isCleanBlankCut: true };
  }
}

export function loadImageElementAsync(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل صورة الصفحة لمعالجة التخطيط'));
    img.src = src;
  });
}

/**
 * Slices a rendered PDF/document page image along true blank inter-line whitespace cuts
 * so untouched original English lines and protected figures can sit above independent expanding Arabic strips.
 */
export async function buildPageInterlinearBands(
  imageDataUrl: string,
  annotations: ImageAnnotationBox[],
  options: { generateSliceDataUrls?: boolean } = {}
): Promise<{
  natWidth: number;
  natHeight: number;
  bands: PageHorizontalBandSlice[];
}> {
  const baseImg = await loadImageElementAsync(imageDataUrl);
  const natW = baseImg.naturalWidth || 1200;
  const natH = baseImg.naturalHeight || 1600;

  const lines = clusterAnnotationsIntoLines(annotations);
  if (lines.length === 0) {
    return {
      natWidth: natW,
      natHeight: natH,
      bands: [
        {
          bandIndex: 0,
          srcY: 0,
          srcEndY: natH,
          srcHeight: natH,
          natWidth: natW,
          natHeight: natH,
          sliceDataUrl: options.generateSliceDataUrls ? imageDataUrl : undefined,
          isProtectedRegion: true,
          items: [],
          avgWordHeightPct: 2.0
        }
      ]
    };
  }

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = natW;
  probeCanvas.height = natH;
  const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
  if (!probeCtx) {
    memoryManager.releaseCanvas(probeCanvas);
    throw new Error('تعذر تهيئة سياق الرسم');
  }
  probeCtx.drawImage(baseImg, 0, 0, natW, natH);

  try {
    // Group adjacent lines if no clean whitespace gap separates them (protects intact diagrams/bordered tables)
    interface RawSliceGroup {
      lines: LineAnnotationCluster[];
      topCutY: number;
      bottomCutY: number;
      isProtectedRegion: boolean;
    }

    const groups: RawSliceGroup[] = [];
    let currentGroupLines: LineAnnotationCluster[] = [lines[0]];
    let groupTopCut = 0;

    for (let i = 0; i < lines.length - 1; i++) {
      const curr = lines[i];
      const next = lines[i + 1];
      const currBottomPx = (curr.bottomPct / 100) * natH;
      const nextTopPx = (next.topPct / 100) * natH;
      const currCyPx = ((curr.topPct + curr.bottomPct) / 2 / 100) * natH;
      const nextCyPx = ((next.topPct + next.bottomPct) / 2 / 100) * natH;
      const avgHpx = (((curr.avgHeightPct + next.avgHeightPct) / 2) / 100) * natH;

      // Search in the inter-line band between the two rows (tolerates slightly padded PDF glyph boxes)
      const searchMin = Math.max(0, Math.round(Math.min(currBottomPx, currCyPx + avgHpx * 0.22) - 3));
      const searchMax = Math.min(natH - 1, Math.round(Math.max(nextTopPx, nextCyPx - avgHpx * 0.22) + 3));

      if (nextCyPx - currCyPx >= Math.max(6, avgHpx * 0.75) && searchMax > searchMin) {
        const { cutY, isCleanBlankCut } = findSafestHorizontalCutPx(probeCtx, natW, searchMin, searchMax);

        if (isCleanBlankCut) {
          groups.push({
            lines: currentGroupLines,
            topCutY: groupTopCut,
            bottomCutY: Math.max(groupTopCut + 4, cutY),
            isProtectedRegion: currentGroupLines.length > 1
          });
          currentGroupLines = [next];
          groupTopCut = Math.max(groupTopCut + 4, cutY);
          continue;
        }
      }

      // Adjacent line overlaps graphics/table vertically: merge into same protected slice
      currentGroupLines.push(next);
    }

    groups.push({
      lines: currentGroupLines,
      topCutY: groupTopCut,
      bottomCutY: natH,
      isProtectedRegion: currentGroupLines.length > 1
    });

    const sliceCanvas = options.generateSliceDataUrls ? document.createElement('canvas') : null;
    const sliceCtx = sliceCanvas ? sliceCanvas.getContext('2d') : null;

    const bands: PageHorizontalBandSlice[] = groups.map((g, bIdx) => {
      const srcY = Math.max(0, Math.min(natH - 1, Math.round(g.topCutY)));
      const srcEndY = Math.max(srcY + 1, Math.min(natH, Math.round(g.bottomCutY)));
      const srcHeight = srcEndY - srcY;

      let sliceDataUrl: string | undefined;
      if (sliceCanvas && sliceCtx) {
        sliceCanvas.width = natW;
        sliceCanvas.height = srcHeight;
        sliceCtx.fillStyle = '#ffffff';
        sliceCtx.fillRect(0, 0, natW, srcHeight);
        sliceCtx.drawImage(probeCanvas, 0, srcY, natW, srcHeight, 0, 0, natW, srcHeight);
        sliceDataUrl = sliceCanvas.toDataURL('image/jpeg', 0.92);
      }

      const items = g.lines.flatMap((l) => l.items);
      const avgWordHeightPct =
        items.length > 0
          ? items.reduce((sum, it) => sum + (it.box.height || 1.8), 0) / items.length
          : 1.8;

      return {
        bandIndex: bIdx,
        srcY,
        srcEndY,
        srcHeight,
        natWidth: natW,
        natHeight: natH,
        sliceDataUrl,
        isProtectedRegion: g.isProtectedRegion,
        items,
        avgWordHeightPct
      };
    });

    if (sliceCanvas) {
      memoryManager.releaseCanvas(sliceCanvas);
    }

    return { natWidth: natW, natHeight: natH, bands };
  } finally {
    memoryManager.releaseCanvas(probeCanvas);
  }
}

/**
 * Computes collision-free horizontal sub-rows for Arabic translations inside a dedicated white band
 * beneath a sliced English row. Automatically wraps colliding neighbors onto subsequent sub-rows
 * while scaling vertical space cleanly across 14px–32px.
 */
let sharedMeasureCtx: CanvasRenderingContext2D | null = null;
function getSharedMeasureCtx(): CanvasRenderingContext2D | null {
  if (sharedMeasureCtx) return sharedMeasureCtx;
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    sharedMeasureCtx = c.getContext('2d');
  } catch {
    sharedMeasureCtx = null;
  }
  return sharedMeasureCtx;
}

/**
 * Computes collision-free horizontal sub-rows for Arabic translations inside a dedicated white band
 * beneath a sliced English row. Automatically wraps colliding neighbors onto subsequent sub-rows
 * while scaling vertical space cleanly across 14px–32px.
 */
export function layoutArabicBandSlots(
  items: ImageAnnotationBox[],
  bandWidthPx: number,
  userArabicFontPx: number,
  _englishRenderHeightPx: number,
  measureCtx?: CanvasRenderingContext2D | null
): BandArabicLayoutResult {
  const safeUserSize = Math.max(14, Math.min(32, userArabicFontPx || 20));
  // Inside dedicated expanded below-line whitespace strips, honor the full 14-32px progression
  // scaled proportionally to the target canvas width so 16 < 20 < 24 < 28 < 32 remain distinct and clear.
  const resolutionScale = Math.max(0.75, Math.min(1.25, bandWidthPx / 1240));
  const effectiveFontPx = Math.max(10, Math.round(safeUserSize * resolutionScale));

  if (!items || items.length === 0) {
    return {
      effectiveFontPx,
      subRowHeightPx: Math.round(effectiveFontPx * 1.45),
      subRowsCount: 0,
      totalBandHeightPx: 0,
      slots: []
    };
  }

  const marginPct = 0.8;
  const hGapPct = Math.max(1.1, (effectiveFontPx / Math.max(320, bandWidthPx)) * 105);
  const subRowEnds: number[] = [];
  const activeCtx = measureCtx || getSharedMeasureCtx();

  const measureWidthPct = (text: string, isPhonetic: boolean): number => {
    const iconAndPadPx = 12 + (isPhonetic ? Math.max(12, Math.round(effectiveFontPx * 0.65)) : 0);
    if (activeCtx) {
      activeCtx.font = `bold ${effectiveFontPx}px "Noto Sans Arabic", Cairo, Arial, sans-serif`;
      const pxW = activeCtx.measureText(text).width + iconAndPadPx + effectiveFontPx * 0.35;
      return Math.min(94, Math.max(2.4, (pxW / Math.max(280, bandWidthPx)) * 100));
    }
    const approxPx = text.length * effectiveFontPx * 0.58 + iconAndPadPx + effectiveFontPx * 0.45;
    return Math.min(94, Math.max(2.4, (approxPx / Math.max(280, bandWidthPx)) * 100));
  };

  const lineClusters = clusterAnnotationsIntoLines(items);
  const effectiveClusters = lineClusters.length > 0 ? lineClusters : [{ items: [...items].sort((a, b) => a.box.x - b.box.x) }];
  const slots: PackedArabicSlot[] = [];

  for (const cluster of effectiveClusters) {
    const clusterStartRow = subRowEnds.length;
    const sortedItems = [...cluster.items].sort((a, b) => a.box.x - b.box.x);

    for (const ann of sortedItems) {
      const rawGloss = (ann.arabicText || '').trim();
      const isPhonetic = Boolean(ann.isPhoneticFallback || ann.needsReview || rawGloss.startsWith('نطق:'));
      const displayText = isPhonetic && !rawGloss.startsWith('نطق:') ? `نطق: ${rawGloss}` : rawGloss;

      const anchorXPct = Math.max(2, Math.min(98, ann.box.x + ann.box.width / 2));
      const widthPct = measureWidthPct(displayText, isPhonetic);
      const idealLeftPct = Math.max(marginPct, Math.min(100 - marginPct - widthPct, anchorXPct - widthPct / 2));

      // Try placing within this line cluster's sub-rows first; nudge gently (<= 3.2%) or push cleanly to next sub-row
      let chosenRow = -1;
      let chosenLeftPct = idealLeftPct;

      for (let r = clusterStartRow; r < subRowEnds.length; r++) {
        const minStart = subRowEnds[r] + hGapPct;
        if (idealLeftPct >= minStart) {
          chosenRow = r;
          chosenLeftPct = idealLeftPct;
          break;
        } else if (minStart - idealLeftPct <= 3.2 && minStart + widthPct <= 100 - marginPct) {
          chosenRow = r;
          chosenLeftPct = minStart;
          break;
        }
      }

      if (chosenRow === -1) {
        chosenRow = subRowEnds.length;
        chosenLeftPct = idealLeftPct;
        subRowEnds.push(chosenLeftPct + widthPct);
      } else {
        subRowEnds[chosenRow] = chosenLeftPct + widthPct;
      }

      slots.push({
        ann,
        displayText,
        isPhonetic,
        anchorXPct,
        centerXPct: chosenLeftPct + widthPct / 2,
        widthPct,
        subRow: chosenRow
      });
    }
  }

  const subRowsCount = Math.max(1, subRowEnds.length);
  const subRowHeightPx = Math.round(effectiveFontPx * 1.48 + (safeUserSize >= 20 ? 4 : 2));
  const extraPad = safeUserSize >= 28 ? 10 : safeUserSize >= 24 ? 8 : safeUserSize >= 20 ? 6 : 4;
  const totalBandHeightPx = subRowsCount * subRowHeightPx + extraPad;

  return {
    effectiveFontPx,
    subRowHeightPx,
    subRowsCount,
    totalBandHeightPx,
    slots
  };
}
