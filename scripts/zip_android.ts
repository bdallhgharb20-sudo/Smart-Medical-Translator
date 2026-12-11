import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const zip = new JSZip();
const androidDir = path.resolve('android');

function addDirToZip(dir: string, zipFolder: JSZip) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    if (file === '.gradle' || file === 'build') continue;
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

addDirToZip(androidDir, zip);

zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }).then((content) => {
  fs.writeFileSync('SmartMedicalTranslator_AndroidStudio_Project.zip', content);
  console.log('Successfully generated SmartMedicalTranslator_AndroidStudio_Project.zip');
});
