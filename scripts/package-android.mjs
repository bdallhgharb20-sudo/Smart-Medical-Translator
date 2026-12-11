import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const PUBLIC_DIR = path.join(ROOT, 'public');
const ANDROID_DIR = path.join(ROOT, 'android');
const ASSETS_WWW = path.join(ANDROID_DIR, 'app', 'src', 'main', 'assets', 'www');
const ASSETS_TESSDATA = path.join(ANDROID_DIR, 'app', 'src', 'main', 'assets', 'tessdata');
const WORKFLOW_FILE = path.join(ROOT, '.github', 'workflows', 'build_android.yml');
const OUTPUT_ZIP = path.join(PUBLIC_DIR, 'SmartMedicalTranslator_AndroidStudio_Project.zip');

function ensureCleanDir(dirPath) {
  if (fs.existsSync(dirPath)) {
    fs.rmSync(dirPath, { recursive: true, force: true });
  }
  fs.mkdirSync(dirPath, { recursive: true });
}

function shouldSkipDistRelPath(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  const lower = norm.toLowerCase();

  if (lower.endsWith('.apk') || lower.endsWith('.zip')) return true;
  if (lower === 'smartmedicaltranslator.html' || lower === 'standalone.html') return true;
  if (lower === 'gofile_download_link.txt') return true;

  // Keep JSON manifests for offline models while avoiding duplicating 118MB raw binary blobs inside ZIP
  if (lower.startsWith('models/') && lower.endsWith('.bin')) return true;

  // Keep primary LSTM worker/core for offline OCR inside bundled WebView
  if (
    lower.startsWith('tesseract/') &&
    lower !== 'tesseract/worker.min.js' &&
    lower !== 'tesseract/tesseract-core-lstm.wasm.js'
  ) {
    return true;
  }

  return false;
}

function copyDirFiltered(srcDir, destDir, relBase = '') {
  if (!fs.existsSync(srcDir)) return;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const relPath = relBase ? path.join(relBase, entry.name) : entry.name;
    if (shouldSkipDistRelPath(relPath)) continue;

    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copyDirFiltered(srcPath, destPath, relPath);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function addDirectoryToZip(zip, fsDir, zipPrefix) {
  if (!fs.existsSync(fsDir)) return;
  const entries = fs.readdirSync(fsDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'build' || entry.name === '.gradle' || entry.name === '.idea') continue;
    const fullPath = path.join(fsDir, entry.name);
    const zipPath = `${zipPrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, zipPath);
    } else if (entry.isFile()) {
      const content = fs.readFileSync(fullPath);
      const options = entry.name === 'gradlew' ? { unixPermissions: '755' } : undefined;
      zip.file(zipPath, content, options);
    }
  }
}

async function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('dist/index.html not found. Run `npm run build` before packaging Android assets.');
  }

  console.log('[package-android] Syncing compiled production web bundle into android/app/src/main/assets/www ...');
  ensureCleanDir(ASSETS_WWW);
  copyDirFiltered(DIST_DIR, ASSETS_WWW);

  console.log('[package-android] Syncing offline OCR tessdata (eng + ara) into android/app/src/main/assets/tessdata ...');
  ensureCleanDir(ASSETS_TESSDATA);
  for (const langFile of ['eng.traineddata', 'ara.traineddata']) {
    const src = path.join(PUBLIC_DIR, 'tessdata', langFile);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(ASSETS_TESSDATA, langFile));
    }
  }

  console.log('[package-android] Packaging SmartMedicalTranslator_AndroidStudio_Project.zip ...');
  const zip = new JSZip();
  addDirectoryToZip(zip, ANDROID_DIR, 'android');
  if (fs.existsSync(WORKFLOW_FILE)) {
    zip.file('.github/workflows/build_android.yml', fs.readFileSync(WORKFLOW_FILE));
  }

  const readmeContent = `# Smart Medical Translator — Android Studio & Signed APK Build Package (v2.0.0)

1. تم تضمين واجهة الويب الإنتاجية المبنية داخل \`android/app/src/main/assets/www/\`.
2. تم تضمين ملفات التعرف الضوئي أوفلاين (eng.traineddata + ara.traineddata) داخل \`android/app/src/main/assets/tessdata/\`.
3. لبناء ملف APK موقّع بمفتاح \`gharb_release_key\` تلقائياً في السحابة:
   - ارفع محتويات المشروع إلى مستودع GitHub وسيعمل سير العمل \`.github/workflows/build_android.yml\` تلقائياً.
   - أو افتح مجلد \`android/\` داخل Android Studio واختر: Build > Generate Signed Bundle / APK.
`;
  zip.file('README_ANDROID_BUILD.md', readmeContent);

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    platform: 'UNIX'
  });

  fs.writeFileSync(OUTPUT_ZIP, zipBuffer);
  const sizeMB = (zipBuffer.length / (1024 * 1024)).toFixed(2);
  console.log(`[package-android] Done! Generated ${OUTPUT_ZIP} (${sizeMB} MB).`);
}

main().catch((err) => {
  console.error('[package-android] Failed:', err);
  process.exit(1);
});
