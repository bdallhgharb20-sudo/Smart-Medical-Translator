const fs = require('fs');

const tsPath = '/app/applet/src/core/android/androidProjectFiles.ts';
let tsContent = fs.readFileSync(tsPath, 'utf8');

// Read our new files
const mainActivityContent = fs.readFileSync('android/app/src/main/java/com/example/smartmedicaltranslator/MainActivity.kt', 'utf8');
const exactEngineContent = fs.readFileSync('android/app/src/main/java/com/example/smartmedicaltranslator/ExactInterlinearEngine.kt', 'utf8');
const pdfInterlinearContent = fs.readFileSync('android/app/src/main/java/com/example/smartmedicaltranslator/PdfInterlinearTranslator.kt', 'utf8');
const xmlLayoutContent = fs.readFileSync('android/app/src/main/res/layout/activity_main.xml', 'utf8');

// Replace MainActivity.kt content in androidProjectFiles.ts
const mainRegex = /path:\s*['"]app\/src\/main\/java\/com\/example\/smartmedicaltranslator\/MainActivity\.kt['"],\s*name:\s*['"]MainActivity\.kt['"],\s*language:\s*['"]kotlin['"],\s*description:\s*['"][^'"]*['"],\s*content:\s*`[\s\S]*?`\s*}/;

const newMainActivityBlock = `path: 'app/src/main/java/com/example/smartmedicaltranslator/MainActivity.kt',
    name: 'MainActivity.kt',
    language: 'kotlin',
    description: 'النشاط الرئيسي الهندسي الشامل - إعداد المبرمج / عبدالله غارب',
    content: \`${mainActivityContent.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`
  }`;

if (mainRegex.test(tsContent)) {
  tsContent = tsContent.replace(mainRegex, newMainActivityBlock);
  console.log('MainActivity.kt replaced in androidProjectFiles.ts');
} else {
  console.log('MainActivity.kt regex not matched in androidProjectFiles.ts');
}

// Replace activity_main.xml in androidProjectFiles.ts
const xmlRegex = /path:\s*['"]app\/src\/main\/res\/layout\/activity_main\.xml['"],\s*name:\s*['"]activity_main\.xml['"],\s*language:\s*['"]xml['"],\s*description:\s*['"][^'"]*['"],\s*content:\s*`[\s\S]*?`\s*}/;

const newXmlBlock = `path: 'app/src/main/res/layout/activity_main.xml',
    name: 'activity_main.xml',
    language: 'xml',
    description: 'واجهة التطبيق المحدثة بأزرار الكاميرا، المعرض، وتنزيل النماذج وترجمة الـ PDF',
    content: \`${xmlLayoutContent.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`
  }`;

if (xmlRegex.test(tsContent)) {
  tsContent = tsContent.replace(xmlRegex, newXmlBlock);
  console.log('activity_main.xml replaced in androidProjectFiles.ts');
} else {
  console.log('activity_main.xml regex not matched in androidProjectFiles.ts');
}

// Replace ExactInterlinearEngine.kt
const exactRegex = /path:\s*['"]app\/src\/main\/java\/com\/example\/smartmedicaltranslator\/ExactInterlinearEngine\.kt['"],\s*name:\s*['"]ExactInterlinearEngine\.kt['"],\s*language:\s*['"]kotlin['"],\s*description:\s*['"][^'"]*['"],\s*content:\s*`[\s\S]*?`\s*}/;

const newExactBlock = `path: 'app/src/main/java/com/example/smartmedicaltranslator/ExactInterlinearEngine.kt',
    name: 'ExactInterlinearEngine.kt',
    language: 'kotlin',
    description: 'محرك الترجمة والطباعة السطرية الدقيقة (Exact Interlinear Engine)',
    content: \`${exactEngineContent.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`
  }`;

if (exactRegex.test(tsContent)) {
  tsContent = tsContent.replace(exactRegex, newExactBlock);
  console.log('ExactInterlinearEngine.kt replaced in androidProjectFiles.ts');
} else {
  console.log('ExactInterlinearEngine.kt regex not matched, checking if needs adding');
}

// Check if PdfInterlinearTranslator.kt exists in androidProjectFiles.ts, if not add it
if (!tsContent.includes('PdfInterlinearTranslator.kt')) {
  const newPdfBlock = `  {
    path: 'app/src/main/java/com/example/smartmedicaltranslator/PdfInterlinearTranslator.kt',
    name: 'PdfInterlinearTranslator.kt',
    language: 'kotlin',
    description: 'مترجم ملازم ومستندات الـ PDF سطر بسطر وكلمة بكلمة عبر مكتبة iText 7 ومحرك ML Kit',
    content: \`${pdfInterlinearContent.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`
  },
];`;
  tsContent = tsContent.replace(/\];\s*$/, newPdfBlock);
  console.log('PdfInterlinearTranslator.kt added to androidProjectFiles.ts');
}

fs.writeFileSync(tsPath, tsContent, 'utf8');
console.log('Successfully updated androidProjectFiles.ts');
