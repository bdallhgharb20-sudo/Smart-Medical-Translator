import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const zip = new JSZip();

// Read standalone.html content
const htmlContent = fs.readFileSync(path.resolve('public/standalone.html'), 'utf-8');
zip.file('index.html', htmlContent);
zip.file('SmartMedicalTranslator.html', htmlContent);

// Add dist assets if available
const distAssetsDir = path.resolve('dist/assets');
if (fs.existsSync(distAssetsDir)) {
  const assetsFolder = zip.folder('assets');
  const files = fs.readdirSync(distAssetsDir);
  for (const file of files) {
    const fullPath = path.join(distAssetsDir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isFile() && assetsFolder) {
      assetsFolder.file(file, fs.readFileSync(fullPath));
    }
  }
}

zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }).then((content) => {
  fs.writeFileSync('public/SmartMedicalTranslator_HTML.zip', content);
  console.log('Successfully generated public/SmartMedicalTranslator_HTML.zip');
});
