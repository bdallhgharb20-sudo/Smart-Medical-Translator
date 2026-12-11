import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

async function createZip(sourceDir, zipFilePath) {
  const zip = new JSZip();

  function addDir(dir, zipFolder) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        const subFolder = zipFolder.folder(file);
        addDir(fullPath, subFolder);
      } else {
        const content = fs.readFileSync(fullPath);
        zipFolder.file(file, content);
      }
    }
  }

  addDir(sourceDir, zip);

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(zipFilePath, buffer);
  console.log(`Created zip archive: ${zipFilePath} (${(buffer.length / 1024).toFixed(1)} KB)`);
}

async function uploadToGoFile(filePath) {
  try {
    console.log('1. Fetching available GoFile server...');
    const serverRes = await fetch('https://api.gofile.io/servers');
    const serverJson = await serverRes.json();
    console.log('Server response:', JSON.stringify(serverJson));

    const serverName = serverJson?.data?.servers?.[0]?.name || 'store1';
    const uploadUrl = `https://${serverName}.gofile.io/contents/uploadfile`;
    console.log(`2. Uploading file to ${uploadUrl} ...`);

    const fileBuffer = fs.readFileSync(filePath);
    const fileName = path.basename(filePath);

    const formData = new FormData();
    const blob = new Blob([fileBuffer], { type: 'application/zip' });
    formData.append('file', blob, fileName);

    const uploadRes = await fetch(uploadUrl, {
      method: 'POST',
      body: formData
    });

    const uploadJson = await uploadRes.json();
    console.log('Upload result:', JSON.stringify(uploadJson));

    if (uploadJson.status === 'ok') {
      const downloadPage = uploadJson.data.downloadPage;
      console.log(`SUCCESS! GoFile Download Link: ${downloadPage}`);
      fs.writeFileSync('gofile_link.json', JSON.stringify({
        status: 'ok',
        downloadPage,
        fileName,
        fileId: uploadJson.data.fileId,
        parentFolder: uploadJson.data.parentFolder,
        timestamp: new Date().toISOString()
      }, null, 2));
      return downloadPage;
    } else {
      console.error('GoFile upload status not ok:', uploadJson);
      return null;
    }
  } catch (err) {
    console.error('Error during GoFile upload:', err);
    return null;
  }
}

async function run() {
  const source = path.resolve('android');
  const zipDest = path.resolve('SmartMedicalTranslator_AndroidStudio_Project.zip');
  await createZip(source, zipDest);
  const link = await uploadToGoFile(zipDest);
  console.log('Done! Final Link:', link);
}

run();
