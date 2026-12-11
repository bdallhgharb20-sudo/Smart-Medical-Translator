import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { ANDROID_STUDIO_PROJECT } from '../src/core/android/androidProjectFiles.js';

async function generateZip() {
  const zip = new JSZip();

  ANDROID_STUDIO_PROJECT.forEach(f => {
    const cleanPath = f.path.replace(/\s*\(.*?\)/, '').trim();
    zip.file(cleanPath, f.content);
  });

  zip.file('settings.gradle.kts', `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "SmartMedicalTranslator"
include(":app")
`);

  zip.file('gradle.properties', `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.enableJetifier=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`);

  zip.file('README_HOW_TO_BUILD_APK.md', `# دليل تجميع تطبيق Android المستقل (APK)
## تطبيق: المترجم الطبي الذكي | Smart Medical Translator
Package Name: com.smartmedicaltranslator.app

### خطوة 1: الفتح في Android Studio
1. افتح Android Studio (نسخة Hedgehog أو أحدث).
2. اختر File > Open وحدد هذا المجلد.
3. انتظر اكتمال Gradle Sync وتحميل مكتبات ML Kit Text Recognition و Jetpack Compose.

### خطوة 2: إنشاء ملف الـ APK بنقرة واحدة
1. من القائمة العلوية: Build > Build Bundle(s) / APK(s) > Build APK(s)
2. سيتم توليد ملف app-debug.apk فوراً في:
   app/build/outputs/apk/debug/app-debug.apk

### خطوة 3: التجميع عبر سطر الأوامر (Terminal)
./gradlew assembleDebug
أو للإصدار النهائي:
./gradlew assembleRelease
`);

  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(path.resolve('public/SmartMedicalTranslator.zip'), buf);
  console.log('Generated public/SmartMedicalTranslator.zip successfully:', buf.length, 'bytes');
}

generateZip().catch(console.error);
