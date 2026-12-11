import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

async function updateAndUploadApk() {
  console.log('--- [1/4] Building latest client web application ---');
  const distDir = path.resolve('dist');
  if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error('Dist directory does not exist! Please run npm run build first.');
    return;
  }

  console.log('--- [2/4] Updating SmartMedicalTranslator.apk with latest dist assets ---');
  const apkPath = path.resolve('public/SmartMedicalTranslator.apk');
  if (!fs.existsSync(apkPath)) {
    console.error('Original APK not found at:', apkPath);
    return;
  }

  const apkBuffer = fs.readFileSync(apkPath);
  const zip = await JSZip.loadAsync(apkBuffer);

  // Remove existing assets/www files to ensure no orphaned old bundle hashes remain
  const filesToRemove = [];
  zip.forEach((relativePath) => {
    if (relativePath.startsWith('assets/www/')) {
      filesToRemove.push(relativePath);
    }
  });
  for (const f of filesToRemove) {
    zip.remove(f);
  }

  // Add all files from dist/ into assets/www/
  function addDistFiles(currentDir, relativePrefix = '') {
    const items = fs.readdirSync(currentDir);
    for (const item of items) {
      if (item.endsWith('.apk') || item.endsWith('.apk.idsig') || item.endsWith('.zip')) {
        continue;
      }
      const fullPath = path.join(currentDir, item);
      const relPath = path.join(relativePrefix, item);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        addDistFiles(fullPath, relPath);
      } else {
        let content = fs.readFileSync(fullPath);
        if (item === 'index.html') {
          // Ensure paths are relative for local WebView execution
          let htmlStr = content.toString('utf-8');
          htmlStr = htmlStr.replace(/href="\/assets\//g, 'href="./assets/');
          htmlStr = htmlStr.replace(/src="\/assets\//g, 'src="./assets/');
          htmlStr = htmlStr.replace(/href="\/manifest\.json"/g, 'href="./manifest.json"');
          htmlStr = htmlStr.replace(/src="\/src\//g, 'src="./src/');
          content = Buffer.from(htmlStr, 'utf-8');
        }
        zip.file(`assets/www/${relPath.replace(/\\/g, '/')}`, content);
      }
    }
  }

  addDistFiles(distDir);

  const updatedApkBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 }
  });

  fs.writeFileSync(apkPath, updatedApkBuffer);
  fs.writeFileSync(path.resolve('dist/SmartMedicalTranslator.apk'), updatedApkBuffer);
  const sizeMb = (updatedApkBuffer.length / (1024 * 1024)).toFixed(2);
  console.log(`[SUCCESS] SmartMedicalTranslator.apk successfully updated (${sizeMb} MB)`);

  console.log('--- [3/4] Requesting GoFile upload server ---');
  const serverRes = await fetch('https://api.gofile.io/servers');
  const serverJson = await serverRes.json();
  const serverName = serverJson?.data?.servers?.[0]?.name || 'store1';
  const uploadUrl = `https://${serverName}.gofile.io/contents/uploadfile`;
  console.log(`Target GoFile server: ${serverName} (${uploadUrl})`);

  console.log('--- [4/4] Uploading APK to GoFile ---');
  const formData = new FormData();
  const blob = new Blob([updatedApkBuffer], { type: 'application/vnd.android.package-archive' });
  formData.append('file', blob, 'SmartMedicalTranslator.apk');

  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    body: formData
  });

  const uploadJson = await uploadRes.json();
  console.log('GoFile API response:', JSON.stringify(uploadJson));

  if (uploadJson.status === 'ok') {
    const downloadPage = uploadJson.data.downloadPage;
    const fileId = uploadJson.data.id || uploadJson.data.fileId;
    console.log('========================================================');
    console.log(`[SUCCESS] GoFile APK Uploaded Successfully!`);
    console.log(`[DOWNLOAD PAGE]: ${downloadPage}`);
    console.log(`[FILE ID]: ${fileId}`);
    console.log(`[SIZE]: ${sizeMb} MB`);
    console.log('========================================================');

    const resultData = {
      status: 'ok',
      downloadPage,
      fileName: 'SmartMedicalTranslator.apk',
      fileId,
      sizeBytes: updatedApkBuffer.length,
      sizeFormatted: `${sizeMb} MB`,
      timestamp: new Date().toISOString()
    };
    fs.writeFileSync('gofile_apk_link.json', JSON.stringify(resultData, null, 2));
    return resultData;
  } else {
    console.error('[ERROR] GoFile upload failed:', uploadJson);
    throw new Error('Upload failed: ' + JSON.stringify(uploadJson));
  }
}

updateAndUploadApk().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
