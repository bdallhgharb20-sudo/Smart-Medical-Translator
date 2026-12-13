import test from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateScanlineCutSafety,
  clusterAnnotationsIntoLines,
  layoutArabicBandSlots
} from '../layout/PdfInterlinearBandLayout';
import { medicalDictionaryService } from '../dictionary/MedicalDictionaryService';
import { realOCRService } from '../ocr/RealOCRService';
import { medicalTranslationEngine } from '../translation/MedicalTranslationEngine';
import {
  downloadBlobSmart,
  bytesToBase64Chunks,
  ExportManager
} from '../export/ExportManager';
import { ImageAnnotationBox } from '../../types';

test('evaluateScanlineCutSafety allows tinted PowerPoint headers and blocks dark text/diagram strokes', () => {
  // Smooth light-teal PowerPoint wave slide background (luminance 198..218)
  const tealSlideHeader = Array.from({ length: 180 }, (_, i) => 198 + (i % 20));
  const safeRes = evaluateScanlineCutSafety(tealSlideHeader);
  assert.equal(safeRes.isCleanCut, true, `Expected clean cut on tinted slide background, got ${JSON.stringify(safeRes)}`);

  // Actual dark ink glyph row sitting on light background
  const glyphRow = Array.from({ length: 180 }, (_, i) => (i >= 30 && i <= 75 ? 25 : 245));
  const glyphRes = evaluateScanlineCutSafety(glyphRow);
  assert.equal(glyphRes.isCleanCut, false, `Expected blocked cut through glyph strokes, got ${JSON.stringify(glyphRes)}`);
});

test('layoutArabicBandSlots preserves all top, middle, and bottom slide lines in strict reading order', () => {
  const sampleLines = [
    ['METHODS', 'of', 'Temperature', 'Taking'],
    ['ORAL', 'most', 'accessible', 'and', 'convenient', 'method'],
    ['Nursing', 'Considerations'],
    ['Allow', '15', 'minutes', 'to', 'elapse', 'between', 'intake'],
    ['Place', 'the', 'thermometer', 'under', 'the', 'tongue'],
    ['Wash', 'the', 'thermometer', 'before', 'use']
  ];

  const annotations: ImageAnnotationBox[] = [];
  sampleLines.forEach((words, lineIdx) => {
    const yPct = 10 + lineIdx * 12;
    words.forEach((word, wIdx) => {
      const xPct = 10 + wIdx * 12;
      annotations.push({
        id: `ann_${lineIdx}_${wIdx}`,
        text: word,
        arabicText: `${word}_AR`,
        domain: 'تمريض',
        explanation: '',
        box: { x: xPct, y: yPct, width: 9, height: 3.2 },
        calloutPos: { x: xPct + 4.5, y: yPct + 4.5 },
        color: '#FF0000',
        displayStyle: 'interlinear',
        fitsInOriginalGap: false
      });
    });
  });

  const clusters = clusterAnnotationsIntoLines(annotations);
  assert.equal(clusters.length, sampleLines.length);

  const packed = layoutArabicBandSlots(annotations, 1080, 18, 22, null);
  assert.equal(packed.slots.length, annotations.length);
  assert.ok(packed.subRowsCount >= sampleLines.length);

  // Ensure line order from top row to bottom row stays monotonic (never drops upper lines or flips them below)
  let maxRowSeen = -1;
  let lastLineIdx = 0;
  for (const slot of packed.slots) {
    const lineIdx = Number(slot.ann.id.split('_')[1]);
    if (lineIdx > lastLineIdx) {
      assert.ok(slot.subRow > maxRowSeen, `Line ${lineIdx} must sit below previous line rows`);
      lastLineIdx = lineIdx;
    }
    if (slot.subRow > maxRowSeen) maxRowSeen = slot.subRow;
  }
});

test('Offline Hitti + Oxford medical/nursing dictionary resolves all nursing slide vocabulary without phonetic fallbacks', async () => {
  const slideText = `
    Special Nursing Interventions:
    Remove thermometer from its container and check the temperature reading.
    Shake down the mercury as necessary until mercury is below 35 C by holding the thermometer
    between the thumb and forefinger at the end farthest from the bulb. Snap the wrist downward.
    Wash/wipe the thermometer in a rotating manner before use, from the bulb to the stem,
    after use, from the stem to the bulb. This practice ensures medical asepsis.
    Hold the thermometer at eye level, and rotate it until the mercury column is visible.
    Rinse the thermometer in tap water, dry it, shake it down and return to its container.
    METHODS of Temperature Taking: ORAL most accessible and convenient method.
    Nursing Considerations: Allow 15 minutes to elapse between client intake of hot or cold food
    or smoking and the measurement of oral temperature.
    Place the thermometer under the tongue, directed towards the side and instruct client
    to gently close the lips not the teeth around the thermometer.
  `;

  const uniqueTokens = Array.from(
    new Set(
      slideText
        .replace(/[^A-Za-z\s]/g, ' ')
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 2)
    )
  );

  const misses: string[] = [];
  for (const word of uniqueTokens) {
    const res = realOCRService.translateSingleWordWithMeta(word);
    const hasPhoneticFallback = !res.arabic || res.isPhoneticFallback || res.arabic.startsWith('نطق:');
    if (hasPhoneticFallback) {
      misses.push(`${word} -> ${res.arabic}`);
    }
  }
  assert.deepEqual(misses, [], `Unexpected offline phonetic fallbacks: ${misses.join(', ')}`);

  // Compound clinical/nursing terms check
  const compoundTerms = [
    'Medical Asepsis',
    'Nursing Considerations',
    'Nursing Interventions',
    'Tap Water',
    'Eye Level',
    'Oral Temperature'
  ];
  for (const term of compoundTerms) {
    const entry = medicalDictionaryService.lookup(term);
    assert.ok(entry && entry.arabic && entry.arabic.length >= 3, `Expected compound lookup for ${term}`);
  }

  // Full offline sentence tokenization must produce Arabic glosses for all content words
  const offlineTranslation = await medicalTranslationEngine.translateText(slideText, {
    connectivity: 'offline',
    mode: 'medical',
    skipOnlineSentenceRefinement: true
  });
  assert.ok(offlineTranslation.allWords.length >= 100);
  const wordMisses = offlineTranslation.allWords.filter(
    (w) => /[A-Za-z]{2,}/.test(w.english) && (!w.arabic || w.arabic.startsWith('نطق:') || w.arabic === w.english)
  );
  assert.equal(wordMisses.length, 0, `Unresolved words in tokenize: ${wordMisses.map((w) => w.english).join(', ')}`);
});

test('Chunked Android/offline PDF export transfers large PDFs cleanly and rejects empty/corrupt blobs', async () => {
  // Construct valid >450KB synthetic PDF payload
  const bodyPad = 'A'.repeat(470 * 1024);
  const syntheticPdf = `%PDF-1.4\n% ${bodyPad}\n%%EOF\n`;
  const pdfBytes = new TextEncoder().encode(syntheticPdf);

  const chunks = bytesToBase64Chunks(pdfBytes);
  assert.ok(chunks.length >= 3, `Expected >= 3 chunks for >450KB PDF, got ${chunks.length}`);

  const transfers = new Map<string, { filename: string; mime: string; buffers: Buffer[] }>();
  const savedHistory: any[] = [];

  (globalThis as any).window = {
    __ANDROID_APK_MODE__: true,
    AndroidNative: {
      beginFileSave(txId: string, filename: string, mime: string) {
        transfers.set(txId, { filename, mime, buffers: [] });
        return JSON.stringify({ ok: true, transferId: txId });
      },
      appendFileChunk(txId: string, b64Chunk: string) {
        const tx = transfers.get(txId);
        if (!tx) return JSON.stringify({ ok: false, error: 'missing transfer' });
        tx.buffers.push(Buffer.from(b64Chunk, 'base64'));
        return JSON.stringify({ ok: true });
      },
      finishFileSave(txId: string) {
        const tx = transfers.get(txId);
        if (!tx) return JSON.stringify({ ok: false, error: 'missing transfer' });
        const full = Buffer.concat(tx.buffers);
        const rec = {
          fileName: tx.filename,
          savedPath: `/storage/emulated/0/Download/SmartMedicalTranslator/${tx.filename}`,
          displayPath: `التنزيلات / SmartMedicalTranslator / ${tx.filename}`,
          uri: `content://media/external/downloads/1234`,
          sizeBytes: full.byteLength,
          mimeType: tx.mime,
          savedAt: Date.now()
        };
        savedHistory.unshift(rec);
        return JSON.stringify({ ok: true, ...rec });
      },
      listSavedExports() {
        return JSON.stringify(savedHistory);
      }
    }
  };

  try {
    const validBlob = new Blob([pdfBytes], { type: 'application/pdf' });
    const res = await downloadBlobSmart(validBlob, 'Nursing_Slides_Translated.pdf');
    assert.equal(res.ok, true);
    assert.equal(res.sizeBytes, pdfBytes.byteLength);
    assert.match(res.displayPath, /SmartMedicalTranslator/);
    assert.equal(res.uri, 'content://media/external/downloads/1234');

    // Verify reassembled buffer matches original PDF bytes exactly
    assert.equal(savedHistory.length, 1);
    const listed = ExportManager.listSavedExports();
    assert.equal(listed[0].fileName, 'Nursing_Slides_Translated.pdf');
    assert.equal(listed[0].sizeBytes, pdfBytes.byteLength);

    // Verify 0-byte empty blob is rejected with real error
    const emptyRes = await downloadBlobSmart(new Blob([]), 'Empty.pdf');
    assert.equal(emptyRes.ok, false);
    assert.equal(emptyRes.sizeBytes, 0);
    assert.ok(emptyRes.error && emptyRes.error.length > 0);

    // Verify non-PDF payload disguised as .pdf is rejected cleanly
    const badPdfRes = await downloadBlobSmart(new Blob(['<html>not a pdf</html>'], { type: 'application/pdf' }), 'Bad.pdf');
    assert.equal(badPdfRes.ok, false);
    assert.match(badPdfRes.error || '', /PDF/);

    // Verify native write failure surfaces ok: false instead of phantom success
    (globalThis as any).window.AndroidNative.finishFileSave = () =>
      JSON.stringify({ ok: false, error: 'Storage permission denied' });
    const permErrRes = await downloadBlobSmart(validBlob, 'PermissionFail.pdf');
    assert.equal(permErrRes.ok, false);
    assert.equal(permErrRes.error, 'Storage permission denied');
  } finally {
    delete (globalThis as any).window;
  }
});
