import fs from 'fs';
import path from 'path';

async function uploadApkToGoFile() {
  const apkPath = path.resolve('public/SmartMedicalTranslator.apk');
  if (!fs.existsSync(apkPath)) {
    console.error('APK file not found at:', apkPath);
    return;
  }

  const uploadUrl = 'https://upload.gofile.io/uploadfile';
  console.log(`1. Uploading SmartMedicalTranslator.apk to ${uploadUrl} ...`);

  const fileBuffer = fs.readFileSync(apkPath);
  const formData = new FormData();
  const blob = new Blob([fileBuffer], { type: 'application/vnd.android.package-archive' });
  formData.append('file', blob, 'SmartMedicalTranslator.apk');

  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    body: formData
  });

  const uploadJson = await uploadRes.json();
  console.log('Upload result:', JSON.stringify(uploadJson));

  if (uploadJson.status === 'ok') {
    const downloadPage = uploadJson.data.downloadPage;
    console.log(`SUCCESS! GoFile APK Download Link: ${downloadPage}`);
    fs.writeFileSync('gofile_apk_link.json', JSON.stringify({
      status: 'ok',
      downloadPage,
      fileName: 'SmartMedicalTranslator.apk',
      fileId: uploadJson.data.fileId,
      timestamp: new Date().toISOString()
    }, null, 2));
    return downloadPage;
  } else {
    console.error('Upload failed:', uploadJson);
    return null;
  }
}

uploadApkToGoFile();
