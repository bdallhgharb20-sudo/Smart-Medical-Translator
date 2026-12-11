import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const zip = new JSZip();
const distDir = path.resolve('dist');

function addDirToZip(dir: string, zipFolder: JSZip) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      const subFolder = zipFolder.folder(file);
      if (subFolder) {
        addDirToZip(fullPath, subFolder);
      }
    } else {
      const content = fs.readFileSync(fullPath);
      zipFolder.file(file, content);
    }
  }
}

addDirToZip(distDir, zip);

zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }).then((content) => {
  fs.writeFileSync('public/SmartMedicalTranslator_WebApp.zip', content);
  console.log('Successfully generated public/SmartMedicalTranslator_WebApp.zip');
});
