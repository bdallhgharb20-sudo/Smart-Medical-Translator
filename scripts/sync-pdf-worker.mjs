import fs from 'fs';
import path from 'path';

const root = process.cwd();
const srcWorker = path.resolve(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs');
const publicDir = path.resolve(root, 'public');

if (fs.existsSync(srcWorker)) {
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }
  const destMjs = path.join(publicDir, 'pdf.worker.min.mjs');
  const destJs = path.join(publicDir, 'pdf.worker.min.js');
  fs.copyFileSync(srcWorker, destMjs);
  fs.copyFileSync(srcWorker, destJs);
  const pkgPath = path.resolve(root, 'node_modules/pdfjs-dist/package.json');
  let version = 'unknown';
  try {
    version = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')).version || version;
  } catch {
    // ignore
  }
  console.log(`[sync-pdf-worker] Synced pdfjs-dist@${version} worker to public/pdf.worker.min.{mjs,js}`);
} else {
  console.warn('[sync-pdf-worker] node_modules/pdfjs-dist/build/pdf.worker.min.mjs not found; skipping sync.');
}
