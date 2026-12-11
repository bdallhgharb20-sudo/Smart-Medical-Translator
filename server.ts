import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import {
  checkRateLimit,
  decryptApiKey,
  encryptApiKey,
  fingerprintApiKey,
  getExpectedProviderForSlot,
  isValidSlotId,
  maskApiKey,
  sanitizeSecretFromText,
  validateApiKeyServer,
  verifyFirebaseBearerToken
} from './server/aiVault';
import {
  ALLOWED_GEMINI_MODELS,
  ALLOWED_OPENAI_MODELS,
  callOpenAIWithKey,
  createGeminiClient,
  executeProviderChain,
  getRecentRequestResult,
  getServerDefaultGeminiKey,
  getServerDefaultOpenAIKey,
  storeRecentRequestResult,
  testProviderKeyLive
} from './server/aiProviderManager';
import {
  fetchCloudWorkflowBuildStatus,
  pushProjectToGitHubAndTriggerBuild
} from './server/githubBuilder';

dotenv.config();

const app = express();
const port = 3000;

app.use(express.json({ limit: '50mb' }));

// Allow bundled Android WebView (appassets.androidplatform.net) to reach /api/* securely
const ALLOWED_ANDROID_ORIGINS = new Set([
  'https://appassets.androidplatform.net',
  'http://localhost',
  'https://localhost',
  'capacitor://localhost'
]);
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ANDROID_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

const aiRequestHeaders = { 'User-Agent': 'aistudio-build' };

// Initialize Gemini SDK if API key is present
const apiKey = process.env.GEMINI_API_KEY;
let aiClient: GoogleGenAI | null = null;
if (apiKey) {
  try {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: aiRequestHeaders }
    });
  } catch (err) {
    console.warn('Failed to initialize GoogleGenAI client:', err);
  }
}

function resolveGofileApkUrl(): string | null {
  try {
    const linkFile = path.resolve('gofile_apk_link.json');
    if (fs.existsSync(linkFile)) {
      const parsed = JSON.parse(fs.readFileSync(linkFile, 'utf-8'));
      if (typeof parsed?.downloadPage === 'string' && parsed.downloadPage.startsWith('https://')) {
        return parsed.downloadPage;
      }
    }
  } catch {
    // ignore parse errors
  }
  return null;
}

function resolveAndroidZipPath(): string | null {
  const candidates = [
    path.resolve('public/SmartMedicalTranslator_AndroidStudio_Project.zip'),
    path.resolve('SmartMedicalTranslator_AndroidStudio_Project.zip'),
    path.resolve('public/SmartMedicalTranslator.zip')
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

// Direct APK Download Endpoint (Serves local signed APK or redirects cleanly to verified GoFile release)
app.get(['/SmartMedicalTranslator.apk', '/download/SmartMedicalTranslator.apk'], (req, res) => {
  const filePath = path.resolve('public/SmartMedicalTranslator.apk');
  if (fs.existsSync(filePath)) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="SmartMedicalTranslator.apk"');
    return res.download(filePath, 'SmartMedicalTranslator.apk');
  }
  const gofileUrl = resolveGofileApkUrl();
  if (gofileUrl) {
    return res.redirect(302, gofileUrl);
  }
  return res.redirect(302, '/install');
});

// PWA 1-Click Install Landing Page
app.get(['/install', '/install-pwa', '/download-apk'], (req, res) => {
  const apkPath = path.resolve('public/SmartMedicalTranslator.apk');
  const apkExists = fs.existsSync(apkPath);
  const apkSizeMb = apkExists
    ? (fs.statSync(apkPath).size / (1024 * 1024)).toFixed(1)
    : null;
  const gofileUrl = resolveGofileApkUrl();
  const hasZip = Boolean(resolveAndroidZipPath());

  res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>تثبيت تطبيق المترجم الطبي الذكي (Android & PWA)</title>
  <style>
    body { font-family: 'Cairo', system-ui, sans-serif; background: #0f172a; color: #f8fafc; padding: 20px; text-align: center; margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; min-height: 100dvh; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 20px; padding: 28px; max-width: 440px; width: 100%; box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.45); }
    h1 { font-size: 22px; font-weight: 800; color: #38bdf8; margin-bottom: 10px; }
    p { font-size: 14px; color: #94a3b8; line-height: 1.65; margin-bottom: 20px; }
    .btn { background: #0284c7; color: white; border: none; padding: 14px 20px; border-radius: 14px; font-weight: 700; font-size: 15px; width: 100%; cursor: pointer; text-decoration: none; display: inline-block; box-sizing: border-box; margin-bottom: 12px; }
    .btn-alt { background: #334155; color: #f8fafc; border: 1px solid #475569; }
    .btn:hover { opacity: 0.94; }
    .note { margin-top: 14px; font-size: 12px; color: #94a3b8; line-height: 1.55; }
  </style>
</head>
<body>
  <div class="card">
    <h1>المترجم الطبي الذكي</h1>
    <p>تثبيت التطبيق مع القاموس الطبي المحلي ونماذج الترجمة والأدوات التعليمية للعمل دون إنترنت.</p>
    <a href="/" class="btn">فتح التطبيق والتثبيت الفوري كـ PWA (موصى به)</a>
    ${apkSizeMb ? `<a href="/SmartMedicalTranslator.apk" class="btn btn-alt" download="SmartMedicalTranslator.apk">تحميل حزمة APK المباشرة (${apkSizeMb} MB)</a>` : gofileUrl ? `<a href="${gofileUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-alt">تحميل حزمة APK الموقّعة عبر GoFile</a>` : ''}
    ${hasZip ? `<a href="/SmartMedicalTranslator.zip" class="btn btn-alt" download="SmartMedicalTranslator_AndroidStudio.zip">تحميل مشروع Android Studio (ZIP)</a>` : ''}
    <div class="note">ملاحظة: لتثبيت فوري وخالٍ من مشاكل الحزم على أندرويد، افتح التطبيق في Chrome واختر «تثبيت التطبيق» (WebAPK) ليعمل بكامل الشاشة أوفلاين.</div>
  </div>
</body>
</html>`);
});

// Direct ZIP Download Endpoint (Immediate Android Studio project download)
app.get(['/SmartMedicalTranslator.zip', '/download-zip', '/download/project.zip'], (req, res) => {
  const filePath = resolveAndroidZipPath();
  if (!filePath) {
    return res.status(404).json({
      success: false,
      error: 'ملف مشروع Android Studio غير متاح حالياً على الخادم.'
    });
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="SmartMedicalTranslator_AndroidStudio.zip"');
  return res.download(filePath, 'SmartMedicalTranslator_AndroidStudio.zip');
});

// GitHub Public Repository Latest Release Inspector (SSRF-safe strict repo slug validation)
app.get('/api/github/release', async (req, res) => {
  const rawRepo = typeof req.query.repo === 'string' ? req.query.repo.trim() : '';
  const cleanRepo = rawRepo
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');

  if (!/^[A-Za-z0-9_.-]{1,60}\/[A-Za-z0-9_.-]{1,100}$/.test(cleanRepo)) {
    return res.status(400).json({
      success: false,
      error: 'صيغة المستودع غير صالحة. استخدم الصيغة: owner/repo'
    });
  }

  try {
    const apiUrl = `https://api.github.com/repos/${cleanRepo}/releases/latest`;
    const ghRes = await fetch(apiUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'SmartMedicalTranslator-PWA'
      }
    });

    if (ghRes.status === 404) {
      return res.status(200).json({
        success: true,
        hasRelease: false,
        repo: cleanRepo,
        repoUrl: `https://github.com/${cleanRepo}`,
        actionsUrl: `https://github.com/${cleanRepo}/actions`,
        message: 'لم يُنشر أي إصدار (Release) بعد في هذا المستودع. يمكنك تشغيل GitHub Actions لبناء APK تلقائياً.'
      });
    }

    if (!ghRes.ok) {
      return res.status(200).json({
        success: false,
        repo: cleanRepo,
        error: `تعذر الاستعلام من GitHub (${ghRes.status}). تأكد من أن المستودع عام وصحيح.`
      });
    }

    const releaseData: any = await ghRes.json();
    const assets: any[] = Array.isArray(releaseData.assets) ? releaseData.assets : [];
    const apkAsset = assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'));

    return res.json({
      success: true,
      hasRelease: true,
      repo: cleanRepo,
      repoUrl: `https://github.com/${cleanRepo}`,
      actionsUrl: `https://github.com/${cleanRepo}/actions`,
      tagName: releaseData.tag_name || '',
      releaseName: releaseData.name || releaseData.tag_name || 'Latest Release',
      publishedAt: releaseData.published_at || '',
      htmlUrl: releaseData.html_url || `https://github.com/${cleanRepo}/releases`,
      apkAsset: apkAsset
        ? {
            name: apkAsset.name,
            downloadUrl: apkAsset.browser_download_url,
            sizeMB: (Number(apkAsset.size || 0) / (1024 * 1024)).toFixed(1)
          }
        : null
    });
  } catch (err: any) {
    return res.status(200).json({
      success: false,
      repo: cleanRepo,
      error: `تعذر الاتصال بـ GitHub API: ${err?.message || 'خطأ في الشبكة'}`
    });
  }
});

// Push entire project + .github/workflows/build_android.yml to GitHub & trigger Cloud APK build
app.post('/api/github/push-and-build', async (req, res) => {
  const clientIp = String(req.ip || req.headers['x-forwarded-for'] || 'unknown');
  const rl = checkRateLimit(`gh_push:${clientIp}`, 10, 60_000);
  if (!rl.allowed) {
    return res.status(429).json({
      success: false,
      error: `تم تجاوز حد المحاولات المؤقت. يرجى الانتظار ${rl.retryAfterSeconds} ثانية.`
    });
  }

  const {
    ownerRepo,
    branch = 'main',
    githubToken,
    createRepoIfMissing = true,
    isPrivate = false,
    forcePush = true,
    includeLargeOfflineModels = false
  } = req.body || {};

  const outcome = await pushProjectToGitHubAndTriggerBuild({
    ownerRepo: String(ownerRepo || ''),
    branch: String(branch || 'main'),
    githubToken: String(githubToken || ''),
    createRepoIfMissing: Boolean(createRepoIfMissing),
    isPrivate: Boolean(isPrivate),
    forcePush: Boolean(forcePush),
    includeLargeOfflineModels: Boolean(includeLargeOfflineModels)
  });

  return res.status(outcome.success ? 200 : 400).json(outcome);
});

// Query 4-stage Cloud APK Build progress from GitHub Actions & Releases
app.get('/api/github/workflow-status', async (req, res) => {
  const repo = typeof req.query.repo === 'string' ? req.query.repo : '';
  const authHeader = req.headers.authorization;
  const optionalToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : undefined;

  const statusResult = await fetchCloudWorkflowBuildStatus({
    ownerRepo: repo,
    githubToken: optionalToken
  });

  return res.status(statusResult.success ? 200 : 400).json(statusResult);
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    mode: 'online_ready',
    timestamp: new Date().toISOString()
  });
});

// Android Build, Asset Sync & Packaging Readiness Status
app.get('/api/android/build-status', (_req, res) => {
  const zipPath = resolveAndroidZipPath();
  const apkPath = path.resolve('public/SmartMedicalTranslator.apk');
  const bundledIndexPath = path.resolve('android/app/src/main/assets/www/index.html');
  const bundledTessEng = path.resolve('android/app/src/main/assets/tessdata/eng.traineddata');
  const bundledTessAra = path.resolve('android/app/src/main/assets/tessdata/ara.traineddata');
  const workflowPath = path.resolve('.github/workflows/build_android.yml');

  const zipSizeMB = zipPath && fs.existsSync(zipPath)
    ? Number((fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2))
    : 0;
  const apkSizeMB = fs.existsSync(apkPath)
    ? Number((fs.statSync(apkPath).size / (1024 * 1024)).toFixed(2))
    : 0;

  res.json({
    success: true,
    applicationId: 'com.smartmedicaltranslator.app',
    versionCode: 2,
    versionName: '2.0.0',
    signingKeyAlias: 'gharb_release_key',
    webBundleSynced: fs.existsSync(bundledIndexPath),
    ocrAssetsSynced: fs.existsSync(bundledTessEng) && fs.existsSync(bundledTessAra),
    zipReady: Boolean(zipPath && fs.existsSync(zipPath)),
    zipSizeMB,
    localApkReady: fs.existsSync(apkPath),
    localApkSizeMB: apkSizeMB,
    gofileUrl: resolveGofileApkUrl(),
    workflowConfigured: fs.existsSync(workflowPath),
    localContainerSdkAvailable: false
  });
});

// Cached Server-side Tesseract Worker for high-speed instant OCR
let cachedServerWorker: any = null;
let cachedWorkerLang: string = '';
let isWorkerInitializing = false;

async function getServerOcrWorker(lang = 'eng') {
  if (cachedServerWorker && cachedWorkerLang === lang) {
    return cachedServerWorker;
  }
  if (isWorkerInitializing) {
    while (isWorkerInitializing) {
      await new Promise(r => setTimeout(r, 80));
    }
    if (cachedServerWorker && cachedWorkerLang === lang) {
      return cachedServerWorker;
    }
  }

  isWorkerInitializing = true;
  try {
    if (cachedServerWorker) {
      try { await cachedServerWorker.terminate(); } catch {}
      cachedServerWorker = null;
    }
    const Tesseract = await import('tesseract.js');
    const localTessdata = path.resolve('public/tessdata');
    const worker = await Tesseract.createWorker(lang, 1, {
      langPath: localTessdata,
      gzip: false
    });
    cachedServerWorker = worker;
    cachedWorkerLang = lang;
    isWorkerInitializing = false;
    return cachedServerWorker;
  } catch (err) {
    isWorkerInitializing = false;
    console.error('Failed to create server Tesseract worker:', err);
    return null;
  }
}

// Server-side OCR Endpoint for robust fallback & high-fidelity processing
app.post('/api/ocr/recognize', async (req, res) => {
  const startTime = Date.now();
  const { image, lang = 'eng' } = req.body;
  if (!image) {
    return res.status(400).json({ error: 'بيانات الصورة مطلوبة' });
  }

  try {
    let buffer: Buffer | null = null;
    let extractedSvgWords: any[] = [];
    let extractedSvgLines: any[] = [];
    let svgRawText = '';

    // If it's an SVG data URI or raw SVG, extract any embedded <text> tags directly
    if (typeof image === 'string' && (image.startsWith('data:image/svg+xml') || image.includes('<svg'))) {
      try {
        let svgString = image;
        if (image.startsWith('data:image/svg+xml;base64,')) {
          svgString = Buffer.from(image.replace('data:image/svg+xml;base64,', ''), 'base64').toString('utf-8');
        } else if (image.startsWith('data:image/svg+xml')) {
          const commaIdx = image.indexOf(',');
          const payload = commaIdx !== -1 ? image.slice(commaIdx + 1) : image;
          try {
            svgString = decodeURIComponent(payload);
          } catch {
            svgString = payload;
          }
        }

        // Extract <text ...>content</text>
        const textRegex = /<text\s+([^>]*?)>([\s\S]*?)<\/text>/gi;
        let match: RegExpExecArray | null;
        let idx = 0;
        const lineTexts: string[] = [];

        while ((match = textRegex.exec(svgString)) !== null) {
          const attrs = match[1];
          const rawContent = match[2].replace(/<[^>]+>/g, '').trim();
          if (!rawContent) continue;

          idx++;
          const xMatch = attrs.match(/\bx=["']?([\d.]+)["']?/i);
          const yMatch = attrs.match(/\by=["']?([\d.]+)["']?/i);
          const fsMatch = attrs.match(/font-size=["']?([\d.]+)["']?/i);

          const posX = xMatch ? parseFloat(xMatch[1]) : 50;
          const posY = yMatch ? parseFloat(yMatch[1]) : 50 + idx * 30;
          const fontSize = fsMatch ? parseFloat(fsMatch[1]) : 16;
          const approxWidth = Math.max(30, rawContent.length * (fontSize * 0.6));
          const approxHeight = Math.max(20, fontSize * 1.3);

          lineTexts.push(rawContent);
          extractedSvgLines.push({
            id: idx,
            text: rawContent,
            left: posX,
            top: posY - fontSize,
            width: approxWidth,
            height: approxHeight,
            conf: 98
          });

          // Also split line into individual words
          const wordsInLine = rawContent.split(/\s+/);
          let currWordX = posX;
          wordsInLine.forEach((w, wIdx) => {
            if (w.trim()) {
              const wWidth = Math.max(20, w.length * (fontSize * 0.6));
              extractedSvgWords.push({
                id: idx * 100 + wIdx,
                text: w.trim(),
                left: Math.round(currWordX),
                top: Math.round(posY - fontSize),
                width: Math.round(wWidth),
                height: Math.round(approxHeight),
                conf: 98
              });
              currWordX += wWidth + 8;
            }
          });
        }

        svgRawText = lineTexts.join('\n');
      } catch (svgParseErr) {
        console.warn('SVG text tag extraction error:', svgParseErr);
      }
    }

    // If SVG tags gave good words, return them immediately
    if (extractedSvgWords.length > 0) {
      return res.json({
        success: true,
        rawText: svgRawText,
        words: extractedSvgWords,
        lines: extractedSvgLines,
        confidence: 98,
        engine: 'SVG_Vector_Parser'
      });
    }

    // Parse image buffer (Base64 PNG / JPEG / WebP)
    const base64Data = image.replace(/^data:image\/[^;]+;base64,/i, '');
    buffer = Buffer.from(base64Data, 'base64');

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'صيغة بيانات الصورة غير صالحة' });
    }

    const worker = await getServerOcrWorker(lang);
    if (!worker) {
      throw new Error('تعذر تهيئة محرك OCR على الخادم');
    }

    // CRITICAL for tesseract.js v7+: TSV & blocks must be requested explicitly in output options
    const ret = await worker.recognize(buffer, {}, { text: true, blocks: true, tsv: true });
    const tData = ret?.data;
    const tsv = tData?.tsv || '';
    const rawText = (tData?.text || '').trim();

    const words: any[] = [];
    const lines: any[] = [];

    if (tsv) {
      const rows = tsv.trim().split('\n');
      const lineGroupMap = new Map<string, { texts: string[]; left: number; top: number; right: number; bottom: number; confs: number[] }>();
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i].split('\t');
        if (cols.length < 12) continue;
        const level = parseInt(cols[0], 10);
        const left = parseInt(cols[6], 10);
        const top = parseInt(cols[7], 10);
        const width = parseInt(cols[8], 10);
        const height = parseInt(cols[9], 10);
        const conf = parseFloat(cols[10]);
        const text = (cols[11] || '').trim();

        if (level === 5 && text && !/^[\s|_~^`•·]+$/.test(text)) {
          const cleanConf = Math.max(10, Math.round(conf));
          words.push({ text, left, top, width, height, conf: cleanConf });
          const lineKey = `${cols[1]}_${cols[2]}_${cols[3]}_${cols[4]}`;
          const grp = lineGroupMap.get(lineKey);
          if (!grp) {
            lineGroupMap.set(lineKey, {
              texts: [text],
              left,
              top,
              right: left + width,
              bottom: top + height,
              confs: [cleanConf]
            });
          } else {
            grp.texts.push(text);
            grp.left = Math.min(grp.left, left);
            grp.top = Math.min(grp.top, top);
            grp.right = Math.max(grp.right, left + width);
            grp.bottom = Math.max(grp.bottom, top + height);
            grp.confs.push(cleanConf);
          }
        }
      }
      lineGroupMap.forEach((grp) => {
        const avgC = Math.round(grp.confs.reduce((a, b) => a + b, 0) / grp.confs.length);
        lines.push({
          text: grp.texts.join(' '),
          left: grp.left,
          top: grp.top,
          width: Math.max(1, grp.right - grp.left),
          height: Math.max(1, grp.bottom - grp.top),
          conf: avgC
        });
      });
    }

    // Fallback if TSV gave 0 words but words or lines object exist
    if (words.length === 0 && Array.isArray(tData?.words)) {
      tData.words.forEach((w: any, idx: number) => {
        const text = (w.text || '').trim();
        if (text) {
          const bbox = w.bbox || { x0: 0, y0: 0, x1: 50, y1: 20 };
          words.push({
            id: idx + 1,
            text,
            left: bbox.x0,
            top: bbox.y0,
            width: bbox.x1 - bbox.x0,
            height: bbox.y1 - bbox.y0,
            conf: Math.max(10, Math.round(w.confidence || 75))
          });
        }
      });
    }

    if (lines.length === 0 && Array.isArray(tData?.lines)) {
      tData.lines.forEach((l: any, idx: number) => {
        const text = (l.text || '').trim();
        if (text) {
          const bbox = l.bbox || { x0: 0, y0: 0, x1: 200, y1: 30 };
          lines.push({
            id: idx + 1,
            text,
            left: bbox.x0,
            top: bbox.y0,
            width: bbox.x1 - bbox.x0,
            height: bbox.y1 - bbox.y0,
            conf: Math.max(10, Math.round(l.confidence || 75))
          });
        }
      });
    }

    // Tesseract v7 nested blocks -> paragraphs -> lines -> words fallback
    if (words.length === 0 && Array.isArray(tData?.blocks)) {
      let wIdx = 0;
      let lIdx = 0;
      for (const block of tData.blocks) {
        for (const para of block?.paragraphs || []) {
          for (const line of para?.lines || []) {
            const lineText = (line?.text || '').trim();
            const lbox = line?.bbox;
            if (lineText && lbox) {
              lIdx++;
              lines.push({
                id: lIdx,
                text: lineText,
                left: lbox.x0,
                top: lbox.y0,
                width: Math.max(1, lbox.x1 - lbox.x0),
                height: Math.max(1, lbox.y1 - lbox.y0),
                conf: Math.max(10, Math.round(line.confidence || 75))
              });
            }
            for (const w of line?.words || []) {
              const wText = (w?.text || '').trim();
              const wbox = w?.bbox;
              if (wText && wbox) {
                wIdx++;
                words.push({
                  id: wIdx,
                  text: wText,
                  left: wbox.x0,
                  top: wbox.y0,
                  width: Math.max(1, wbox.x1 - wbox.x0),
                  height: Math.max(1, wbox.y1 - wbox.y0),
                  conf: Math.max(10, Math.round(w.confidence || 75))
                });
              }
            }
          }
        }
      }
    }

    const executionTimeMs = Date.now() - startTime;
    const finalRawText = rawText || words.map(w => w.text).join(' ');
    const blockCount = Math.max(1, Math.ceil(lines.length / 2));
    const highConfWords = words.filter(w => (w.conf || 0) >= 70).length;
    const lowConfWords = words.filter(w => (w.conf || 0) < 50).length;
    const avgConfidence = words.length > 0
      ? Math.round(words.reduce((s, w) => s + (w.conf || 0), 0) / words.length)
      : (lines.length > 0 ? 90 : 0);

    res.json({
      success: true,
      rawText: finalRawText,
      words,
      lines,
      confidence: avgConfidence,
      engine: 'Server_Tesseract_Engine',
      diagnostics: {
        executionTimeMs,
        blockCount,
        lineCount: lines.length,
        wordCount: words.length,
        characterCount: finalRawText.length,
        highConfidenceCount: highConfWords,
        lowConfidenceCount: lowConfWords,
        avgConfidence,
        timestamp: new Date().toISOString(),
        serverMemoryMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        status: 'ready'
      }
    });
  } catch (err: any) {
    console.error('Server OCR error:', err);
    res.status(500).json({ error: err.message || 'حدث خطأ أثناء معالجة OCR في الخادم' });
  }
});

// Server OCR Engine Diagnostics & Health Telemetry Endpoint
app.get('/api/ocr/diagnostics', async (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: 'online',
    engine: 'Server_Tesseract_V7',
    workerInitialized: Boolean(cachedServerWorker),
    cachedLanguage: cachedWorkerLang || 'eng',
    supportedPipelines: [
      'SVG_Vector_Parser',
      'HighRes_Bicubic_Rasterizer',
      'Adaptive_Contrast_Sharpening',
      'Dark_Slide_Color_Inversion',
      'Adaptive_Otsu_Thresholding'
    ],
    telemetry: {
      uptimeSeconds: Math.round(process.uptime()),
      heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
      rssMb: Math.round(mem.rss / 1024 / 1024),
      timestamp: new Date().toISOString()
    }
  });
});

// Server-side AI status, Encrypted Key Vault, and Multi-Provider Smart Proxy
const ALLOWED_AI_ACTIONS = new Set([
  'translate',
  'word_by_word',
  'explain_lecture',
  'summarize',
  'translate_ocr_tokens',
  'vision_ocr_translate'
]);

const quotaCooldownUntil = new Map<string, number>();
const aiResponseCache = new Map<string, { data: any; source: string; cachedAt: number }>();
const MAX_AI_CACHE_ENTRIES = 240;
const AI_CACHE_TTL_MS = 1000 * 60 * 45; // 45 minutes

function getOpenAIKey(): string {
  return getServerDefaultOpenAIKey();
}

function resolveRequestedModel(requestedModel?: unknown): { provider: 'gemini' | 'openai'; model: string } {
  const m = typeof requestedModel === 'string' ? requestedModel.trim() : '';
  if (ALLOWED_OPENAI_MODELS.has(m)) {
    return { provider: 'openai', model: m };
  }
  if (ALLOWED_GEMINI_MODELS.has(m)) {
    return { provider: 'gemini', model: m };
  }
  return { provider: 'gemini', model: 'gemini-4-hydrogen' };
}

function extractRetrySeconds(err: any): number {
  const msg = String(err?.message || '');
  const retryMatch = msg.match(/retry in\s+(\d+(?:\.\d+)?)s/i) || msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (retryMatch) {
    const parsed = Math.ceil(parseFloat(retryMatch[1]));
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(180, Math.max(5, parsed));
    }
  }
  return 60;
}

function getCooldownRemainingSeconds(model: string): number {
  const until = quotaCooldownUntil.get(model) || 0;
  if (Date.now() >= until) {
    quotaCooldownUntil.delete(model);
    return 0;
  }
  return Math.max(1, Math.ceil((until - Date.now()) / 1000));
}

function buildCacheKey(model: string, action: string, payloadKey: string): string {
  return `${model}::${action}::${payloadKey}`;
}

function getCachedAiResponse(key: string) {
  const entry = aiResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > AI_CACHE_TTL_MS) {
    aiResponseCache.delete(key);
    return null;
  }
  return entry;
}

function setCachedAiResponse(key: string, data: any, source: string) {
  if (aiResponseCache.size >= MAX_AI_CACHE_ENTRIES) {
    const oldestKey = aiResponseCache.keys().next().value;
    if (oldestKey) aiResponseCache.delete(oldestKey);
  }
  aiResponseCache.set(key, { data, source, cachedAt: Date.now() });
}

const STRICT_APP_CHAT_SYSTEM_INSTRUCTION = `أنت المساعد الذكي المتخصص الحصري لتطبيق «المترجم الطبي الذكي» (Smart Medical Translator).
مهمتك وعقلك وذاكرتك مخصصة بالكامل لـ 3 مهام فقط، ويُمنع منعاً باتاً الخلط أو التخبيص أو الخروج عنها:

1) **الترجمة التعليمية كلمة بكلمة (Interlinear Word-by-Word):**
   - الحفاظ على النص الإنجليزي أو اللاتيني الأصلي كما هو 100% دون أي تغيير أو حذف.
   - وضع المعنى العربي المباشر والموجز لكل كلمة بدون استثناء (بما في ذلك أدوات التعريف، حروف الجر، الأفعال المساعدة، الضمائر، الاختصارات، والمصطلحات اللاتينية والطبية) تحت الكلمة باللون الأحمر التعليمي (#FF0000) أو بصيغة منظمة واضحة:
     مثال توضيحي: \`word\` ➔ [معناها]، ثم تقديم الترجمة السلسة للجملة كاملة.

2) **الشرح الطبي والأكاديمي والعام المبني على المعاجم (معجم حتّي الطبي + قاموس أكسفورد الشامل):**
   - شرح وترجمة المحاضرات، الملازم الطبية والهندسية والتقنية، الصور، التحاليل، التشريح، علوم الحاسوب، الرياضيات، والتمريض بأسلوب جامعي مبسط ودقيق.
   - تفكيك الجذور والبادئات واللواحق اللاتينية واليونانية عند وجود مصطلحات مركبة، مع الالتزام الكامل بعرض النص الأصلي والرموز والمعادلات حرفياً 100% دون تعديل.
   - الإجابة فقط استناداً إلى المحتوى العلمي الصحيح والمرفقات المقدمة من المستخدم دون اختلاق أو هلوسة.

3) **دليل أزرار وشاشات تطبيق «المترجم الطبي الذكي» فقط:**
   - إرشاد المستخدم بدقة حول أزرار ووظائف التطبيق الحالية:
     • «الرئيسية»: الوصول السريع لكل الأدوات.
     • «تحويل وترجمة ملازم PDF والمستندات كلمة بكلمة»: رفع ملفات PDF (يدعم حتى 500 صفحة تلقائياً عبر دفعات من 15 صفحة مع حفظ وإمكانية إيقاف واستئناف في IndexedDB) وملفات Word، تشغيل ملزمة تجريبية، وتصدير PDF مترجم باللون الأحمر فوق الصفحات والرسومات.
     • «ترجمة الصور والرسومات كلمة بكلمة»: رفع أو لصق صورة طبية وعرض الترجمة الحمراء فوق الكلمات والرسومات.
     • «ماسح OCR الطبي والكاميرا الحية»: زر «تشغيل كاميرا الهاتف (Live Scanner)» مع خيار «البث الحي المستمر» للترجمة الفورية بطبقة حمراء فوق الكاميرا، وزر الالتقاط والقص وتحسين التباين.
     • «الترجمة الطبية الثنائية» و«الترجمة التعليمية كلمة بكلمة»: ترجمة جملة بجملة وكلمة بكلمة مع إعدادات التفصيل والتخصص.
     • «اشرح لي المحاضرة» و«لخّص لي الملزمة» و«قسّم الملزمة»: تحليل المحاضرات وأسئلة المراجعة والملخصات.
     • «القاموس الطبي»: البحث في معجم حتّي والسوابق واللواحق، بطاقات الفلاش، والاختبارات الذاتية.
     • «مكتبتي» و«الإعدادات»: إدارة الملفات المحفوظة، نماذج أوفلاين، اختيار نموذج الذكاء الاصطناعي (Gemini / ChatGPT)، والوضع الليلي.

قواعد الصرامة (عدم الخلط أو التخبيص):
- إذا سأل المستخدم خارج هذه التخصصات الثلاثة (مثل برمجة عامة غير متعلقة بالتطبيق، سياسة، أخبار، طبخ، سوالف عامة، قصص)، اعتذر بلباقة وأعد توجيهه فوراً إلى تخصصات التطبيق (الترجمة كلمة بكلمة، الشرح الطبي، أو مساعدة أزرار التطبيق).
- لا تخترع أزراراً أو شاشات غير موجودة في القائمة أعلاه.
- أجب بلغة عربية فصحى واضحة ومنظمة ومباشرة.`;

// Authenticated API Key Vault: Validate, Encrypt (AES-256-GCM bound to uid:slotId), and Optional Live Test
app.post('/api/ai-keys/save', async (req, res) => {
  let user;
  try {
    user = await verifyFirebaseBearerToken(req.headers.authorization);
  } catch (authErr: any) {
    return res.status(authErr?.status === 503 ? 503 : 401).json({
      success: false,
      error: 'يجب تسجيل الدخول بحساب Google بمصادقة صالحة لحفظ المفاتيح.'
    });
  }

  const rl = checkRateLimit(`keys:${user.uid}`, 30, 60_000);
  if (!rl.allowed) {
    return res.status(429).json({
      success: false,
      error: `تم تجاوز حد طلبات حفظ المفاتيح. يرجى الانتظار ${rl.retryAfterSeconds} ثانية.`
    });
  }

  const { slotId, apiKey: rawKey, runTest = true } = req.body || {};
  if (!isValidSlotId(slotId)) {
    return res.status(400).json({ success: false, error: 'معرف خانة المفتاح غير صالح.' });
  }

  const expectedProvider = getExpectedProviderForSlot(slotId);
  if (req.body?.provider && req.body.provider !== expectedProvider) {
    return res.status(400).json({ success: false, error: 'عدم تطابق بين الخانة ومزود الذكاء الاصطناعي.' });
  }

  const validation = validateApiKeyServer(expectedProvider, rawKey);
  if (!validation.valid) {
    return res.status(400).json({
      success: false,
      error: validation.error || 'صيغة مفتاح API غير صالحة.'
    });
  }

  const encryptedPayload = encryptApiKey(validation.cleaned, user.uid, slotId);
  const maskedKey = maskApiKey(validation.cleaned);
  const keyFingerprint = fingerprintApiKey(validation.cleaned);
  const nowIso = new Date().toISOString();

  let status: 'untested' | 'valid' | 'invalid' | 'quota_limited' = 'untested';
  let statusMessage = `تم تشفير المفتاح وحفظه بأمان (${maskedKey}).`;
  let lastTestedAt: string | undefined;

  if (runTest) {
    const testResult = await testProviderKeyLive({
      provider: expectedProvider,
      apiKey: validation.cleaned
    });
    status = testResult.status;
    statusMessage = testResult.message;
    lastTestedAt = new Date().toISOString();
  }

  console.log(`[AI Vault] Key saved for uid=${user.uid.slice(0, 8)}... slot=${slotId} provider=${expectedProvider} status=${status}`);

  return res.json({
    success: true,
    slotId,
    provider: expectedProvider,
    maskedKey,
    encryptedPayload,
    keyFingerprint,
    status,
    statusMessage,
    lastTestedAt,
    updatedAt: nowIso
  });
});

// Authenticated API Key Live Connection Test (raw candidate key OR uid-bound encryptedPayload)
app.post('/api/ai-keys/test', async (req, res) => {
  let user;
  try {
    user = await verifyFirebaseBearerToken(req.headers.authorization);
  } catch (authErr: any) {
    return res.status(authErr?.status === 503 ? 503 : 401).json({
      success: false,
      valid: false,
      status: 'invalid',
      error: 'يجب تسجيل الدخول بحساب Google بمصادقة صالحة لاختبار المفاتيح.'
    });
  }

  const rl = checkRateLimit(`keys:${user.uid}`, 30, 60_000);
  if (!rl.allowed) {
    return res.status(429).json({
      success: false,
      valid: false,
      status: 'quota_limited',
      error: `تم تجاوز حد طلبات الاختبار. يرجى الانتظار ${rl.retryAfterSeconds} ثانية.`
    });
  }

  const { slotId, apiKey: candidateKey, encryptedPayload, model } = req.body || {};
  if (!isValidSlotId(slotId)) {
    return res.status(400).json({ success: false, valid: false, status: 'invalid', error: 'معرف الخانة غير صالح.' });
  }

  const expectedProvider = getExpectedProviderForSlot(slotId);
  if (req.body?.provider && req.body.provider !== expectedProvider) {
    return res.status(400).json({ success: false, valid: false, status: 'invalid', error: 'مزود غير متطابق مع الخانة.' });
  }

  let keyToTest = '';
  if (typeof candidateKey === 'string' && candidateKey.trim()) {
    const val = validateApiKeyServer(expectedProvider, candidateKey);
    if (!val.valid) {
      return res.status(400).json({
        success: false,
        valid: false,
        status: 'invalid',
        error: val.error || 'صيغة المفتاح غير صالحة.'
      });
    }
    keyToTest = val.cleaned;
  } else if (typeof encryptedPayload === 'string' && encryptedPayload.trim()) {
    const dec = decryptApiKey(encryptedPayload.trim(), user.uid, slotId);
    if (!dec.ok) {
      return res.status(403).json({
        success: false,
        valid: false,
        status: 'needs_resave',
        error: 'تعذر فك تشفير المفتاح لهذا الحساب (قد يعود لحساب آخر أو تغيّر مفتاح الخادم). أعد إدخال المفتاح وحفظه.'
      });
    }
    keyToTest = dec.apiKey;
  } else {
    return res.status(400).json({
      success: false,
      valid: false,
      status: 'invalid',
      error: 'يرجى توفير مفتاح API أو حفظه قبل إجراء الاختبار.'
    });
  }

  const testOutcome = await testProviderKeyLive({
    provider: expectedProvider,
    apiKey: keyToTest,
    model: typeof model === 'string' ? model : undefined
  });

  console.log(`[AI Vault] Key test for uid=${user.uid.slice(0, 8)}... slot=${slotId} provider=${expectedProvider} valid=${testOutcome.valid} status=${testOutcome.status}`);

  return res.json({
    success: true,
    valid: testOutcome.valid,
    status: testOutcome.status,
    provider: expectedProvider,
    model: testOutcome.model,
    message: testOutcome.message,
    testedAt: new Date().toISOString()
  });
});

app.get('/api/ai/status', (req, res) => {
  const geminiReady = Boolean(getServerDefaultGeminiKey() || aiClient);
  const openaiReady = Boolean(getOpenAIKey());
  const defaultModel = geminiReady
    ? 'gemini-4-hydrogen'
    : openaiReady
      ? 'gpt-4o-mini'
      : 'gemini-4-hydrogen';
  const activeProvider = geminiReady ? 'gemini' : openaiReady ? 'openai' : 'offline';
  const retryAfterSeconds = getCooldownRemainingSeconds(defaultModel);
  const supportedGemini = Array.from(ALLOWED_GEMINI_MODELS);
  const supportedOpenAI = Array.from(ALLOWED_OPENAI_MODELS);

  res.json({
    success: true,
    serverConfigured: geminiReady || openaiReady,
    activeProvider,
    providers: {
      gemini: {
        configured: geminiReady,
        models: supportedGemini
      },
      openai: {
        configured: openaiReady,
        models: supportedOpenAI
      }
    },
    defaultModel,
    isQuotaExceeded: retryAfterSeconds > 0,
    retryAfterSeconds,
    supportedModels: [...supportedGemini, ...supportedOpenAI]
  });
});

app.post('/api/ai/test-key', async (req, res) => {
  // Verify optional Bearer token if supplied so spoofed tokens fail loudly
  if (req.headers.authorization) {
    try {
      await verifyFirebaseBearerToken(req.headers.authorization);
    } catch {
      return res.status(401).json({ success: false, error: 'رمز المصادقة غير صالح.' });
    }
  }

  const resolved = resolveRequestedModel(req.body?.model);
  const selectedModel = resolved.model;
  const serverKey = resolved.provider === 'openai' ? getOpenAIKey() : getServerDefaultGeminiKey();

  if (!serverKey) {
    return res.status(200).json({
      success: false,
      needsServerKey: true,
      provider: resolved.provider,
      model: selectedModel,
      error:
        resolved.provider === 'openai'
          ? 'مفتاح OpenAI الافتراضي غير مهيأ على الخادم (اختياري). يمكنك تسجيل الدخول وإضافة مفتاحك من قسم الإعدادات أو الاعتماد على Gemini / المحرك المحلي.'
          : 'مفتاح Gemini الافتراضي غير مهيأ على الخادم. يمكنك تسجيل الدخول وإضافة مفتاحك في الإعدادات أو الاستمرار بالمحرك المحلي دون إنترنت.'
    });
  }

  const outcome = await testProviderKeyLive({
    provider: resolved.provider,
    apiKey: serverKey,
    model: selectedModel
  });

  if (outcome.valid) {
    return res.json({
      success: true,
      provider: resolved.provider,
      model: outcome.model,
      message: outcome.message
    });
  }

  if (outcome.status === 'quota_limited') {
    quotaCooldownUntil.set(selectedModel, Date.now() + 60_000);
    return res.status(200).json({
      success: false,
      isQuotaExceeded: true,
      retryAfterSeconds: 60,
      provider: resolved.provider,
      model: outcome.model,
      error: outcome.message
    });
  }

  return res.status(200).json({
    success: false,
    provider: resolved.provider,
    model: outcome.model,
    error: outcome.message
  });
});

// Online AI Translation & Medical Assistance Endpoint (Server-Side Multi-Provider Manager)
app.post('/api/ai/process', async (req, res) => {
  let verifiedUid: string | null = null;
  if (req.headers.authorization) {
    try {
      const user = await verifyFirebaseBearerToken(req.headers.authorization);
      verifiedUid = user.uid;
    } catch {
      return res.status(401).json({
        success: false,
        error: 'انتهت صلاحية الجلسة أو الرمز غير صالح. يرجى إعادة تسجيل الدخول.',
        fallbackAvailable: true
      });
    }
  }

  const rlKey = `proc:${verifiedUid || req.ip || 'anon'}`;
  const rl = checkRateLimit(rlKey, 65, 60_000);
  if (!rl.allowed) {
    return res.status(429).json({
      success: false,
      isQuotaExceeded: true,
      retryAfterSeconds: rl.retryAfterSeconds,
      fallbackAvailable: true,
      error: `تم تجاوز حد الطلبات المؤقت (${rl.retryAfterSeconds} ثانية). يعمل المحرك الطبي المحلي تلقائياً.`
    });
  }

  const { action, text, options, userKeySlots, routingConfig, requestId } = req.body || {};
  const resolved = resolveRequestedModel(req.body?.model);

  if (typeof action !== 'string' || !ALLOWED_AI_ACTIONS.has(action)) {
    return res.status(400).json({
      success: false,
      error: 'نوع العملية غير مدعوم.',
      fallbackAvailable: true
    });
  }

  const dedupHit = getRecentRequestResult(requestId);
  if (dedupHit) {
    return res.json(dedupHit);
  }

  const safeText = typeof text === 'string' ? text.slice(0, 24000) : '';
  const safeTokens: string[] = Array.isArray(req.body?.tokens)
    ? req.body.tokens
        .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t: string) => t.trim().slice(0, 100))
        .slice(0, 80)
    : safeText
    ? [safeText.slice(0, 100)]
    : [];

  // Cache check only when user uses default routing (so key-test or provider switches stay deterministic)
  let cacheKey: string | null = null;
  if (!Array.isArray(userKeySlots) || userKeySlots.length === 0) {
    if (action === 'translate_ocr_tokens' && safeTokens.length > 0) {
      cacheKey = buildCacheKey(resolved.model, action, safeTokens.map((t) => t.toLowerCase()).join('|'));
    } else if (action !== 'vision_ocr_translate' && safeText.trim()) {
      const optTag = JSON.stringify(options || {});
      cacheKey = buildCacheKey(resolved.model, action, `${optTag}::${safeText.trim()}`);
    }
    if (cacheKey) {
      const cached = getCachedAiResponse(cacheKey);
      if (cached) {
        return res.json({
          success: true,
          data: cached.data,
          source: cached.source,
          provider: ALLOWED_OPENAI_MODELS.has(cached.source) ? 'openai' : 'gemini',
          model: cached.source,
          cached: true
        });
      }
    }
  }

  const detailMode =
    options?.explanationDepth === 'academic_detailed'
      ? 'شرح أكاديمي تفصيلي موسع مع تفكيك الجذور اللاتينية والربط السريري'
      : 'شرح سريري موجز ومركز لطلاب الطب';
  const specialtyFocus =
    options?.specialtyFocus && options.specialtyFocus !== 'general'
      ? `التركيز التخصصي المطلوب: ${options.specialtyFocus}.`
      : '';

  let prompt = '';
  if (action === 'translate') {
    const targetLang = options?.targetLang === 'en' ? 'الإنجليزية' : 'العربية';
    const sourceLang = options?.sourceLang === 'ar' ? 'العربية' : 'الإنجليزية';
    const style = options?.style || 'medical';

    prompt = `أنت مترجم علمي وطبي وأكاديمي خبير يجمع بين دقة معجم حتّي الطبي وشمولية قاموس أكسفورد الإنجليزي. ${specialtyFocus}
المهمة: ترجم النص التالي بدقة فائقة من ${sourceLang} إلى ${targetLang}.
نوع الترجمة: ${style === 'medical' ? 'ترجمة طبية وعلمية رصينة' : style === 'academic' ? 'ترجمة أكاديمية وتقنية دقيقة' : 'ترجمة شاملة واضحة للمصطلحات العامة والتقنية والطبية'}.
أسلوب التوضيح: ${detailMode}.

شروط الترجمة الصارمة:
1. حافظ على النص الأصلي، أسماء الأدوية، أسماء الأمراض، المعادلات، الرموز الحسابية، الاختصارات، الوحدات والجرعات والأرقام، وبنية الجداول والفقرات كما هي 100% دون تغيير الأصل.
2. لا تحذف أو تختلق أي كلمة أو رمز أو معلومة.
3. ترجم كل المحتوى الطبي والعلمي والحاسوبي والعام بدقة تامة دون تجاهل أي كلمة غير طبية.
4. اذكر المصطلحات الهامة مع مقابلها بين قوسين عند الحاجة.

النص المطلوب ترجمته:
"""${safeText}"""

قم بالرد بصيغة JSON فقط تحتوي على:
{
  "translation": "الترجمة الكاملة السليمة",
  "extractedTerms": [
    { "term": "المصطلح بالإنجليزية", "arabic": "المقابل بالعربي", "definition": "شرح علمي موجز مع تفكيك الجذر اللاتيني إن وجد", "domain": "التخصص الطبي أو الأكاديمي" }
  ],
  "clarifications": "توضيحات علمية وملاحظات لغوية للمصطلحات اللاتينية والتقنية والجمل المعقدة"
}`;
  } else if (action === 'word_by_word') {
    prompt = `أنت معلم لغوي وعلمي خبير باللغتين العربية والإنجليزية (معجم حتّي الطبي + قاموس أكسفورد الشامل) ومتقن لأسلوب الترجمة بين السطور (Interlinear Word-by-Word Translation). ${specialtyFocus}
المهمة: تحليل الجملة أو الفقرة التالية (سواء كانت طبية أو تقنية أو أكاديمية أو عامة) وتقديم ترجمة دقيقة كلمة بكلمة أسفل كل كلمة أو رمز:
النص:
"""${safeText}"""

شروط صارمة:
1. حافظ على الكلمات والرموز الإنجليزية الأصلية تماماً كما وردت في المصدر بنسبة 100% دون تصحيح أو حذف أو تغيير حرف واحد.
2. لكل كلمة أو رمز رياضي بدون استثناء (أدوات التعريف، حروف الجر، الأفعال، المصطلحات العامة والتقنية والحاسوبية والطبية واللاتينية، والرموز مثل = و x و + و < و >)، قدّم معنى عربياً واحداً مباشراً وموجزاً ومطابقاً للسياق (بدون شرطات مائلة "/" وبدون أقواس وبدون علامة "—" وبدون تكرار النص الإنجليزي).
3. أسلوب الشرح: ${detailMode}.

المطلوب إخراج النتيجة بتنسيق JSON فقط بالشكل التالي:
{
  "fullTranslation": "الترجمة العربية الكاملة السليمة للجملة",
  "words": [
    {
      "english": "الكلمة بالإنجليزية تماماً دون تغيير",
      "arabic": "معنى عربي مباشر وموجز",
      "partOfSpeech": "نوع الكلمة (اسم/فعل/حرف جر/مصطلح تقني/رمز رياضي...)",
      "isMedicalTerm": true,
      "note": "تفكيك الجذر اللاتيني أو ملاحظة سياقية"
    }
  ],
  "explanation": "شرح علمي منظم للجملة يوضح المفهوم الطبي أو التقني والأكاديمي للطلاب",
  "keyTerms": [
    { "term": "المصطلح", "arabic": "المعنى", "field": "التخصص مثلا علم الأجنة أو علوم الحاسوب أو أكسفورد عام" }
  ]
}`;
  } else if (action === 'explain_lecture') {
    prompt = `أنت أستاذ طب ومحاضر جامعي في العلوم الصحية. ${specialtyFocus}
المهمة: شرح وتفكيك المحاضرة / الملزمة التالية للطلاب باللغة العربية بأسلوب تعليمي متقن (${detailMode}):
النص:
"""${safeText}"""

المطلوب إخراج JSON فقط يحتوي على:
{
  "title": "عنوان المحاضرة أو الموضوع",
  "sections": [
    {
      "heading": "العنوان الرئيسي أو الفرعي",
      "originalSnippet": "مقتطف من النص الأصلي",
      "translation": "ترجمة المقتطف بالعربية",
      "explanation": "شرح علمي مفصل ومبسّط باللغة العربية يربط الفسيولوجيا بالسريريات",
      "examples": ["أمثلة سريرية أو توضيحية"],
      "keyTerms": ["المصطلحات الأساسية مع جذرها اللاتيني"]
    }
  ],
  "conceptRelations": "توضيح العلاقات والترابط بين مفاهيم المحاضرة",
  "reviewQuestions": [
    {
      "question": "سؤال تدريبي للمراجعة",
      "options": ["خيار أ", "خيار ب", "خيار ج", "خيار د"],
      "correctAnswer": "الخيار الصحيح",
      "explanation": "شرح سبب الإجابة الصحيحة"
    }
  ]
}`;
  } else if (action === 'summarize') {
    const summaryType = options?.summaryType || 'medium';
    prompt = `أنت أستاذ ومراجع طبي خبير. ${specialtyFocus}
المهمة: تلخيص الملزمة أو المحتوى الطبي التالي للطلاب بحسب نوع التلخيص المطلوب: "${summaryType}".
النص:
"""${safeText}"""

المطلوب إخراج JSON فقط يحتوي على:
{
  "summaryType": "${summaryType}",
  "executiveSummary": "خلاصة مكثفة للمحتوى",
  "bulletPoints": [
    {
      "point": "نقطة مهمة ملخصة",
      "sourceParagraph": "الفقرة الأصلية المقابلة من النص"
    }
  ],
  "keyDefinitions": [
    { "term": "المصطلح", "definition": "التعريف الدقيق المستخرج من المحتوى" }
  ],
  "comparisons": [
    { "conceptA": "المفهوم الأول", "conceptB": "المفهوم الثاني", "comparison": "أوجه الشبه والاختلاف" }
  ],
  "examQuestions": [
    "سؤال امتحاني متوقع 1",
    "سؤال امتحاني متوقع 2"
  ]
}`;
  } else if (action === 'translate_ocr_tokens') {
    prompt = `أنت معجمي ومترجم موسوعي يجمع بين معجم حتّي الطبي وقاموس أكسفورد الإنجليزي-العربي، متخصص في أسلوب الترجمة بين السطور كلمة بكلمة أسفل الكلمات الإنجليزية واللاتينية والرموز (Interlinear Mode).
القواعد الصارمة:
1. ممنوع اختراع أو إضافة أو تعديل أي كلمة أو حرف لم يرد في قائمة المدخلات أدناه؛ أعد قيمة "source" مطابقة حرفياً بنسبة 100%.
2. ترجم كل كلمة أو رمز في القائمة دون استثناء: بما في ذلك الكلمات العامة والأكاديمية والتقنية (مثل used, bit, bits, sampling, sample, rate, task, tasks)، أدوات التعريف (the -> الـ، a/an -> نكرة)، حروف الجر، الأفعال المساعدة، المصطلحات الطبية واللاتينية، والرموز الحسابية (= -> يساوي، × أو x كضرب -> في). وإذا كانت الكلمة اسم علم نادر بلا مقابل عربي، اكتب نطقها العربي واضحاً (مثل "نطق: ...").
3. اجعل "translation" معنى عربياً واحداً مباشراً وموجزاً قدر الإمكان بدون أقواس وبدون "—" وبدون تكرار النص الإنجليزي لتظهر مباشرة أسفل الكلمة باللون الأحمر #FF0000 بنمط بين السطور.

قائمة الكلمات المستخرجة من الصورة أو الملزمة:
${JSON.stringify(safeTokens)}

أخرج JSON فقط بهذه البنية:
{
  "translations": [
    {
      "source": "نفس الكلمة تماماً من القائمة بدون تغيير",
      "translation": "معنى عربي موجز ومباشر",
      "domain": "التخصص الطبي أو الأكاديمي أو العام",
      "explanation": "ملاحظة موجزة أو جذر المصطلح"
    }
  ]
}`;
  } else if (action === 'vision_ocr_translate') {
    prompt = `You are an expert clinical OCR and medical translation specialist.
Carefully inspect this medical image (it may be a lab test result, prescription, medical textbook page, histology diagram, clinical scan, or anatomy illustration).
The image may be clear or blurry, dark, low-contrast, or handwritten. Carefully decipher all visible text.

STRICT RULES:
1. Detect ONLY English medical words, test names, anatomy labels, or clinical text that ACTUALLY appear in this specific image.
2. DO NOT invent, hallucinate, or assume any words not physically present in this image!
3. If the image contains NO legible text, return: {"rawText": "", "items": []}
4. For each detected text element:
   - "english": The exact text transcribed from the image.
   - "arabic": Accurate medical Arabic translation according to standard Arab medical terminology (Hitti Medical Dictionary).
   - "box": Bounding box coordinates in percentage of image width/height (0.0 to 100.0):
     * "x": left edge percentage (0 to 100)
     * "y": top edge percentage (0 to 100)
     * "width": width percentage (1 to 100)
     * "height": height percentage (1 to 100)
   - "domain": Medical specialty.
   - "confidence": Recognition confidence (0 to 100).
   - "explanation": Brief 1-sentence medical explanation in Arabic for students.

Output ONLY valid JSON with this exact structure:
{
  "rawText": "full transcribed text from the image",
  "items": [
    {
      "english": "word or phrase",
      "arabic": "الترجمة الطبية الدقيقة",
      "box": { "x": 15.0, "y": 25.0, "width": 20.0, "height": 4.5 },
      "domain": "التخصص الطبي",
      "confidence": 95,
      "explanation": "شرح طبي موجز"
    }
  ]
}`;
  }

  const execOutcome = await executeProviderChain<string>({
    uid: verifiedUid,
    userKeySlots: Array.isArray(userKeySlots) ? userKeySlots : undefined,
    routingConfig,
    requestedModel: req.body?.model,
    requestId,
    inputChars: prompt.length,
    runCandidate: async (candidate, targetModel) => {
      let outputText = '';
      if (candidate.provider === 'openai') {
        if (action === 'vision_ocr_translate' && typeof req.body?.image === 'string') {
          outputText = await callOpenAIWithKey({
            apiKey: candidate.apiKey,
            model: targetModel,
            jsonMode: true,
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'image_url', image_url: { url: req.body.image } },
                  { type: 'text', text: prompt }
                ]
              }
            ]
          });
        } else {
          outputText = await callOpenAIWithKey({
            apiKey: candidate.apiKey,
            model: targetModel,
            jsonMode: true,
            messages: [
              { role: 'system', content: 'You respond ONLY in valid JSON adhering strictly to the schema.' },
              { role: 'user', content: prompt }
            ]
          });
        }
      } else {
        const client = createGeminiClient(candidate.apiKey);
        if (action === 'vision_ocr_translate' && typeof req.body?.image === 'string') {
          const imageStr = req.body.image;
          const base64Data = imageStr.replace(/^data:image\/\w+;base64,/, '');
          const mimeType = imageStr.match(/^data:(image\/\w+);base64,/)?.[1] || 'image/jpeg';
          const response = await client.models.generateContent({
            model: targetModel,
            contents: [
              {
                role: 'user',
                parts: [
                  { inlineData: { data: base64Data, mimeType } },
                  { text: prompt }
                ]
              }
            ],
            config: { responseMimeType: 'application/json' }
          });
          outputText = response.text || '{}';
        } else {
          const response = await client.models.generateContent({
            model: targetModel,
            contents: prompt,
            config: { responseMimeType: 'application/json' }
          });
          outputText = response.text || '{}';
        }
      }
      return { result: outputText, outputChars: outputText.length };
    }
  });

  if (execOutcome.errorCode === 'CROSS_USER_FORBIDDEN') {
    return res.status(403).json({
      success: false,
      error: execOutcome.errorMessage,
      slotUpdates: execOutcome.slotUpdates,
      fallbackAvailable: true
    });
  }

  if (execOutcome.errorCode === 'BAD_REQUEST') {
    return res.status(400).json({
      success: false,
      error: execOutcome.errorMessage,
      provider: execOutcome.provider,
      model: execOutcome.model,
      fallbackAvailable: true
    });
  }

  if (!execOutcome.success || !execOutcome.result) {
    return res.status(200).json({
      success: false,
      needsServerKey: execOutcome.errorCode === 'NO_KEYS',
      isQuotaExceeded: execOutcome.errorCode === 'QUOTA_EXCEEDED',
      retryAfterSeconds: execOutcome.errorCode === 'QUOTA_EXCEEDED' ? 60 : undefined,
      fallbackAvailable: true,
      provider: execOutcome.provider || 'none',
      model: execOutcome.model || resolved.model,
      slotUpdates: execOutcome.slotUpdates,
      error: execOutcome.errorMessage || 'تعذرت المعالجة السحابية، تم التبديل للمحرك الطبي المحلي.',
      source: 'local_offline_hitti_engine'
    });
  }

  let parsedData: any = {};
  try {
    parsedData = JSON.parse(execOutcome.result);
  } catch {
    parsedData = { rawOutput: execOutcome.result };
  }

  if (action === 'translate_ocr_tokens' && parsedData?.translations && Array.isArray(parsedData.translations)) {
    const validLower = new Set(safeTokens.map((t) => t.toLowerCase()));
    parsedData.translations = parsedData.translations.filter((item: any) => {
      const src = String(item?.source || '').toLowerCase().trim();
      return validLower.has(src);
    });
  }

  if (cacheKey && execOutcome.model) {
    setCachedAiResponse(cacheKey, parsedData, execOutcome.model);
  }

  const responsePayload = {
    success: true,
    data: parsedData,
    source: execOutcome.model,
    provider: execOutcome.provider,
    model: execOutcome.model,
    keySlotUsed: execOutcome.keySlotUsed,
    fallbackTriggered: execOutcome.fallbackTriggered,
    slotUpdates: execOutcome.slotUpdates,
    usageEstimate: execOutcome.usageEstimate
  };

  storeRecentRequestResult(requestId, responsePayload);
  console.log(
    `[AI Manager] action=${action} provider=${execOutcome.provider} model=${execOutcome.model} slot=${execOutcome.keySlotUsed} fallback=${execOutcome.fallbackTriggered}`
  );

  return res.json(responsePayload);
});

// Dedicated Strictly-Scoped Multimodal AI Chat Endpoint (Gemini & ChatGPT)
app.post('/api/ai/chat', async (req, res) => {
  let verifiedUid: string | null = null;
  if (req.headers.authorization) {
    try {
      const user = await verifyFirebaseBearerToken(req.headers.authorization);
      verifiedUid = user.uid;
    } catch {
      return res.status(401).json({
        success: false,
        error: 'انتهت صلاحية الجلسة أو الرمز غير صالح. يرجى إعادة تسجيل الدخول.'
      });
    }
  }

  const rlKey = `chat:${verifiedUid || req.ip || 'anon'}`;
  const rl = checkRateLimit(rlKey, 45, 60_000);
  if (!rl.allowed) {
    return res.status(429).json({
      success: false,
      isQuotaExceeded: true,
      retryAfterSeconds: rl.retryAfterSeconds,
      error: `تم تجاوز حد طلبات المحادثة مؤقتاً (${rl.retryAfterSeconds} ثانية).`
    });
  }

  const { messages, attachments, currentScreen, translationPrefs, userKeySlots, routingConfig, requestId } = req.body || {};
  const resolved = resolveRequestedModel(req.body?.model);

  const dedupHit = getRecentRequestResult(requestId);
  if (dedupHit) {
    return res.json(dedupHit);
  }

  const safeMessages: Array<{ role: 'user' | 'assistant'; text: string }> = Array.isArray(messages)
    ? messages
        .filter((m: any) => m && typeof m.text === 'string')
        .slice(-14)
        .map((m: any) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          text: String(m.text).slice(0, 12000)
        }))
    : [];

  const safeAttachments: Array<{
    name: string;
    mimeType: string;
    dataBase64?: string;
    extractedText?: string;
  }> = Array.isArray(attachments)
    ? attachments
        .filter((a: any) => a && typeof a.name === 'string')
        .slice(0, 4)
        .map((a: any) => ({
          name: String(a.name).slice(0, 160),
          mimeType: String(a.mimeType || 'application/octet-stream').slice(0, 100),
          dataBase64: typeof a.dataBase64 === 'string' ? a.dataBase64.slice(0, 14_000_000) : undefined,
          extractedText: typeof a.extractedText === 'string' ? a.extractedText.slice(0, 28000) : undefined
        }))
    : [];

  if (safeMessages.length === 0 && safeAttachments.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'يرجى كتابة سؤال أو إرفاق صورة أو ملف.'
    });
  }

  const contextNote = [
    currentScreen ? `الشاشة المفتوحة حالياً لدى المستخدم: ${String(currentScreen).slice(0, 80)}` : '',
    translationPrefs?.explanationDepth
      ? `تفضيل عمق الشرح: ${translationPrefs.explanationDepth === 'academic_detailed' ? 'تفصيلي أكاديمي مع الجذور اللاتينية' : 'موجز سريري'}`
      : '',
    translationPrefs?.specialtyFocus && translationPrefs.specialtyFocus !== 'general'
      ? `التخصص الطبي المختار: ${translationPrefs.specialtyFocus}`
      : ''
  ]
    .filter(Boolean)
    .join('\n');

  const systemInstruction = contextNote
    ? `${STRICT_APP_CHAT_SYSTEM_INSTRUCTION}\n\n[سياق الجلسة الحالي]\n${contextNote}`
    : STRICT_APP_CHAT_SYSTEM_INSTRUCTION;

  const totalInputChars =
    systemInstruction.length +
    safeMessages.reduce((sum, m) => sum + m.text.length, 0) +
    safeAttachments.reduce((sum, a) => sum + (a.extractedText?.length || 0), 0);

  const execOutcome = await executeProviderChain<string>({
    uid: verifiedUid,
    userKeySlots: Array.isArray(userKeySlots) ? userKeySlots : undefined,
    routingConfig,
    requestedModel: req.body?.model,
    requestId,
    inputChars: totalInputChars,
    runCandidate: async (candidate, targetModel) => {
      let replyText = '';
      if (candidate.provider === 'openai') {
        const openAiMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [
          { role: 'system', content: systemInstruction }
        ];

        safeMessages.forEach((msg, idx) => {
          const isLastUser = idx === safeMessages.length - 1 && msg.role === 'user';
          if (isLastUser && safeAttachments.length > 0) {
            const contentParts: any[] = [];
            let docTexts = '';
            for (const att of safeAttachments) {
              if (att.mimeType.startsWith('image/') && att.dataBase64) {
                const url = att.dataBase64.startsWith('data:')
                  ? att.dataBase64
                  : `data:${att.mimeType};base64,${att.dataBase64}`;
                contentParts.push({ type: 'image_url', image_url: { url } });
              } else if (att.extractedText) {
                docTexts += `\n\n--- محتوى الملف المرفق (${att.name}) ---\n${att.extractedText}\n--- نهاية الملف ---`;
              }
            }
            contentParts.push({ type: 'text', text: `${msg.text}${docTexts}`.trim() });
            openAiMessages.push({ role: 'user', content: contentParts });
          } else {
            openAiMessages.push({ role: msg.role, content: msg.text });
          }
        });

        replyText = await callOpenAIWithKey({
          apiKey: candidate.apiKey,
          model: targetModel,
          messages: openAiMessages
        });
      } else {
        const client = createGeminiClient(candidate.apiKey);
        const contents = safeMessages.map((msg, idx) => {
          const isLastUser = idx === safeMessages.length - 1 && msg.role === 'user';
          const parts: any[] = [];
          let combinedUserText = msg.text;

          if (isLastUser && safeAttachments.length > 0) {
            for (const att of safeAttachments) {
              if ((att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf') && att.dataBase64) {
                const pureB64 = att.dataBase64.replace(/^data:[^;]+;base64,/, '');
                parts.push({
                  inlineData: { mimeType: att.mimeType, data: pureB64 }
                });
              }
              if (att.extractedText) {
                combinedUserText += `\n\n--- محتوى المستند المرفق (${att.name}) ---\n${att.extractedText}\n--- نهاية المستند ---`;
              }
            }
          }
          parts.push({ text: combinedUserText || 'حلّل وترجم المرفق كلمة بكلمة طبياً.' });
          return {
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts
          };
        });

        const response = await client.models.generateContent({
          model: targetModel,
          contents,
          config: { systemInstruction }
        });
        replyText = (response.text || '').trim();
      }
      return { result: replyText, outputChars: replyText.length };
    }
  });

  if (execOutcome.errorCode === 'CROSS_USER_FORBIDDEN') {
    return res.status(403).json({
      success: false,
      error: execOutcome.errorMessage,
      slotUpdates: execOutcome.slotUpdates
    });
  }

  if (execOutcome.errorCode === 'BAD_REQUEST') {
    return res.status(400).json({
      success: false,
      error: execOutcome.errorMessage,
      provider: execOutcome.provider,
      model: execOutcome.model
    });
  }

  if (!execOutcome.success || !execOutcome.result) {
    return res.status(200).json({
      success: false,
      needsServerKey: execOutcome.errorCode === 'NO_KEYS',
      isQuotaExceeded: execOutcome.errorCode === 'QUOTA_EXCEEDED',
      retryAfterSeconds: execOutcome.errorCode === 'QUOTA_EXCEEDED' ? 60 : undefined,
      provider: execOutcome.provider || 'none',
      model: execOutcome.model || resolved.model,
      slotUpdates: execOutcome.slotUpdates,
      error: sanitizeSecretFromText(execOutcome.errorMessage || 'تعذر إكمال الرد السحابي حالياً.')
    });
  }

  const chatPayload = {
    success: true,
    reply: execOutcome.result,
    provider: execOutcome.provider,
    model: execOutcome.model,
    keySlotUsed: execOutcome.keySlotUsed,
    fallbackTriggered: execOutcome.fallbackTriggered,
    slotUpdates: execOutcome.slotUpdates,
    usageEstimate: execOutcome.usageEstimate
  };

  storeRecentRequestResult(requestId, chatPayload);
  console.log(
    `[AI Chat] provider=${execOutcome.provider} model=${execOutcome.model} slot=${execOutcome.keySlotUsed} fallback=${execOutcome.fallbackTriggered}`
  );

  return res.json(chatPayload);
});

async function startServer() {
  const httpServer = http.createServer(app);

  // Serve local Tesseract worker/core bundles and tessdata without SPA HTML fallback
  app.use('/tesseract', express.static(path.resolve('public/tesseract'), {
    fallthrough: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.js')) {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      } else if (filePath.endsWith('.wasm')) {
        res.setHeader('Content-Type', 'application/wasm');
      }
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
  }));
  app.use('/tessdata', express.static(path.resolve('public/tessdata'), {
    fallthrough: false
  }));

  // Serve static assets from public (icons, models, pdf worker, archives)
  app.use(express.static('public'));

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static('dist', {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.json')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        }
      })
    );
    app.get('*', (req, res) => {
      res.sendFile('dist/index.html', { root: '.' });
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on port ${port}`);
  });
}

startServer();
