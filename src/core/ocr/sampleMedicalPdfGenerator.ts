import jsPDF from 'jspdf';

export interface GeneratedSamplePdf {
  fileName: string;
  title: string;
  buffer: ArrayBuffer;
  pageCount: number;
}

function renderAnatomyDiagramDataUrl(type: 'cardiac' | 'embryology'): string | null {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 460;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Clean medical textbook canvas background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.textBaseline = 'middle';

  if (type === 'cardiac') {
    // Figure caption at top-left
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText('Figure 1.1 Cardiac Chambers', 36, 42);

    // Schematic heart outline (chambers)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;

    // Right Atrium (viewer left)
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(210, 145, 220, 105);
    ctx.strokeRect(210, 145, 220, 105);

    // Right Ventricle
    ctx.fillStyle = '#bfdbfe';
    ctx.fillRect(210, 265, 220, 125);
    ctx.strokeRect(210, 265, 220, 125);

    // Left Atrium
    ctx.fillStyle = '#fee2e2';
    ctx.fillRect(465, 145, 220, 105);
    ctx.strokeRect(465, 145, 220, 105);

    // Left Ventricle
    ctx.fillStyle = '#fecaca';
    ctx.fillRect(465, 265, 220, 125);
    ctx.strokeRect(465, 265, 220, 125);

    // Aorta arch bar above Left Ventricle
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(485, 78, 175, 48);
    ctx.strokeRect(485, 78, 175, 48);

    // Septum vertical divider
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(434, 145, 27, 245);
    ctx.strokeRect(434, 145, 27, 245);

    // Crisp dark horizontal OCR-friendly labels inside diagram boxes & side callouts
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText('Aorta', 536, 102);
    ctx.fillText('Atrium', 278, 196);
    ctx.fillText('Atrium', 535, 196);
    ctx.fillText('Ventricle', 260, 326);
    ctx.fillText('Ventricle', 515, 326);

    // Side anatomical labels with pointer lines
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(155, 255);
    ctx.lineTo(215, 255);
    ctx.stroke();
    ctx.fillText('Valve', 58, 255);

    ctx.beginPath();
    ctx.moveTo(685, 315);
    ctx.lineTo(745, 315);
    ctx.stroke();
    ctx.fillText('Myocardium', 755, 315);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText('Figure 2.1 Embryo Cleavage', 36, 42);

    // Stage 1 circle: Zygote
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(170, 215, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Arrow 1 -> 2
    ctx.beginPath();
    ctx.moveTo(255, 215);
    ctx.lineTo(325, 215);
    ctx.stroke();

    // Stage 2: Morula cluster
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(435, 215, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    [
      [410, 190],
      [455, 190],
      [410, 238],
      [455, 238],
      [433, 214]
    ].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Arrow 2 -> 3
    ctx.beginPath();
    ctx.moveTo(525, 215);
    ctx.lineTo(595, 215);
    ctx.stroke();

    // Stage 3: Blastocyst
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(730, 215, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(700, 185, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp horizontal labels clearly placed for OCR pass
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText('Zygote', 124, 330);
    ctx.fillText('Morula', 388, 330);
    ctx.fillText('Blastocyst', 662, 330);
    ctx.fillText('Cavity', 750, 238);
    ctx.fillText('Trophoblast', 735, 98);
  }

  return canvas.toDataURL('image/png');
}

function writeWideSpacedParagraph(
  doc: jsPDF,
  text: string,
  xMm: number,
  startYMm: number,
  maxWidthMm: number,
  lineHeightMm: number
): number {
  const lines = doc.splitTextToSize(text, maxWidthMm) as string[];
  let y = startYMm;
  for (const line of lines) {
    doc.text(line, xMm, y);
    y += lineHeightMm;
  }
  return y;
}

/**
 * ينشئ ملف PDF طبي حقيقي غير مترجم متعدد الصفحات (فقرات طبية إنجليزية/لاتينية + رسومات تشريحية مسماة)
 * جاهز للتجربة والترجمة التعليمية التلقائية كلمة بكلمة.
 */
export function generateUntranslatedMedicalSamplePdf(): GeneratedSamplePdf {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const margin = 16;
  const maxWidth = 178;

  // ---------------- PAGE 1: Cardiovascular Anatomy ----------------
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Medical Anatomy Lecture 01: Cardiovascular System', margin, 15);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('1. Structure of the Heart and Blood Flow', margin, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  let y = writeWideSpacedParagraph(
    doc,
    'The heart is a hollow muscular organ located in the mediastinum between the lungs. Venous blood enters the right atrium from the vena cava and passes through the tricuspid valve into the right ventricle.',
    margin,
    47,
    maxWidth,
    9.2
  );

  y += 3;
  y = writeWideSpacedParagraph(
    doc,
    'During ventricular systole, oxygenated blood is pumped from the left ventricle through the aortic valve into the aorta to supply systemic tissues and vital organs.',
    margin,
    y,
    maxWidth,
    9.2
  );

  // Embedded anatomical schematic diagram image on Page 1
  const cardiacDiagram = renderAnatomyDiagramDataUrl('cardiac');
  if (cardiacDiagram) {
    doc.addImage(cardiacDiagram, 'PNG', margin, y + 4, 178, 84);
    y += 96;
  } else {
    y += 14;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Clinical Note on Pericardium and Valves', margin, y + 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  writeWideSpacedParagraph(
    doc,
    'The myocardium receives arterial oxygen via the coronary arteries during diastole. Inflammation of the pericardium causes chest pain and friction.',
    margin,
    y + 12,
    maxWidth,
    9.2
  );

  // ---------------- PAGE 2: Human Embryology ----------------
  doc.addPage('a4', 'portrait');
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Medical Embryology Lecture 02: Fertilization and Cleavage', margin, 15);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('1. Fertilization and Zygote Formation', margin, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  let y2 = writeWideSpacedParagraph(
    doc,
    'Fertilization is a sequence of molecular events in the uterine tube. A spermatozoon penetrates the corona radiata and fuses with an oocyte to form a diploid zygote.',
    margin,
    47,
    maxWidth,
    9.2
  );

  y2 += 3;
  y2 = writeWideSpacedParagraph(
    doc,
    'Cleavage consists of repeated mitotic divisions of the zygote, producing smaller cells called blastomeres. By day three, the morula enters the uterus and forms a blastocyst.',
    margin,
    y2,
    maxWidth,
    9.2
  );

  const embryoDiagram = renderAnatomyDiagramDataUrl('embryology');
  if (embryoDiagram) {
    doc.addImage(embryoDiagram, 'PNG', margin, y2 + 4, 178, 84);
    y2 += 96;
  } else {
    y2 += 14;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Implantation and Enzyme Activity', margin, y2 + 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  writeWideSpacedParagraph(
    doc,
    'Acrosomal enzymes including hyaluronidase digest the extracellular matrix around the oocyte before membrane fusion and cortical reaction prevent polyspermy.',
    margin,
    y2 + 12,
    maxWidth,
    9.2
  );

  const buffer = doc.output('arraybuffer');

  return {
    fileName: 'Sample_Medical_Lecture_Untranslated.pdf',
    title: 'ملزمة طبية تجريبية غير مترجمة (القلب والأجنة)',
    buffer,
    pageCount: 2
  };
}

export function downloadUntranslatedMedicalSamplePdf(): string {
  const sample = generateUntranslatedMedicalSamplePdf();
  if (typeof document !== 'undefined') {
    const blob = new Blob([sample.buffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = sample.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return sample.fileName;
}
