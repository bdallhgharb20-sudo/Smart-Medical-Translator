const fs = require('fs');

// 1. Write ExactInterlinearEngine.kt to android/.../
const exactEngineCode = `package com.example.smartmedicaltranslator

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

/**
 * محرك الترجمة والطباعة السطرية الدقيقة (Exact Interlinear Engine)
 * يقوم باستخراج النصوص والمصطلحات الطبية بالـ ML Kit ورسم الترجمة السطرية مباشرة تحت كل كلمة أصلية
 * إعداد المبرمج / عبدالله غارب
 */
class ExactInterlinearEngine(private val translatorManager: TranslatorManager) {

    private val textRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    suspend fun processAndRenderInterlinear(originalBitmap: Bitmap): Bitmap? {
        return withContext(Dispatchers.Default) {
            try {
                val inputImage = InputImage.fromBitmap(originalBitmap, 0)
                val textResult = textRecognizer.process(inputImage).await()

                // إنشاء صورة متطابقة قابلة للرسم
                val outputBitmap = originalBitmap.copy(Bitmap.Config.ARGB_8888, true)
                val canvas = Canvas(outputBitmap)

                // إعداد قلم رسم الترجمة العربية (اللون الأحمر المخصص للترجمة السطرية)
                val arabicPaint = Paint().apply {
                    color = Color.parseColor("#9C0006") // لون أحمر طبي واضح
                    textSize = 20f
                    isAntiAlias = true
                    style = Paint.Style.FILL
                    textAlign = Paint.Align.CENTER
                }

                for (block in textResult.textBlocks) {
                    for (line in block.lines) {
                        for (element in line.elements) {
                            val englishWord = element.text.trim()
                            val box = element.boundingBox

                            if (englishWord.length > 1 && box != null) {
                                // ترجمة الكلمة عبر القاموس الطبي المحلي
                                val arabicTranslation = translatorManager.translateWord(englishWord)

                                if (arabicTranslation.isNotEmpty() && arabicTranslation != englishWord) {
                                    // حساب المنتصف الأفقي للكلمة الإنجليزية
                                    val centerX = box.exactCenterX()
                                    // وضع النص العربي مباشرة تحت الكلمة الإنجليزية
                                    val positionY = box.bottom.toFloat() + 18f

                                    // رسم الكلمة المترجمة تحت الأصلية
                                    canvas.drawText(arabicTranslation, centerX, positionY, arabicPaint)
                                }
                            }
                        }
                    }
                }
                outputBitmap
            } catch (e: Exception) {
                e.printStackTrace()
                null
            }
        }
    }
}
`;

fs.writeFileSync('android/app/src/main/java/com/example/smartmedicaltranslator/ExactInterlinearEngine.kt', exactEngineCode);
console.log('Saved android/.../ExactInterlinearEngine.kt');

// 2. Updated MainActivity.kt
const mainActivityCode = `package com.example.smartmedicaltranslator

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.util.Log
import android.view.View
import android.widget.Button
import android.widget.ImageView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.itextpdf.kernel.pdf.PdfDocument
import com.itextpdf.kernel.pdf.PdfReader
import com.itextpdf.kernel.pdf.PdfWriter
import com.itextpdf.kernel.pdf.canvas.parser.PdfTextExtractor
import com.itextpdf.kernel.pdf.canvas.parser.listener.LocationTextExtractionStrategy
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.File
import java.io.InputStream

// ===================================================================================
// الهندسة البرمجية الشاملة لتطبيق "المترجم الطبي الذكي" - الإصدار الهندسي المستقر
// إعداد المبرمج / عبدالله غارب
// ===================================================================================

class MainActivity : AppCompatActivity() {

    private lateinit var translatorManager: TranslatorManager
    private lateinit var imageEngine: ExactInterlinearEngine
    private lateinit var pdfEngine: PdfInterlinearTranslator

    private var isTaskRunning = false
    private var currentJob: Job? = null

    private var ivPreview: ImageView? = null
    private var tvStatusInfo: TextView? = null

    // لاقط الكاميرا الرسمي
    private val takePictureLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val originalBitmap = result.data?.extras?.get("data") as? Bitmap
            if (originalBitmap != null) {
                processAndShowInterlinear(originalBitmap)
            } else {
                Toast.makeText(this, "تعذر قراءة الصورة من الكاميرا، يرجى المحاولة مرة أخرى", Toast.LENGTH_SHORT).show()
            }
        }
    }

    // لاقط اختيار الصور من المعرض
    private val pickImageLauncher = registerForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        if (uri != null) {
            try {
                contentResolver.openInputStream(uri)?.use { inputStream ->
                    val bitmap = BitmapFactory.decodeStream(inputStream)
                    if (bitmap != null) {
                        processAndShowInterlinear(bitmap)
                    }
                }
            } catch (e: Exception) {
                Toast.makeText(this, "تعذر قراءة الصورة المختارة: \${e.localizedMessage}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    // لاقط اختيار ملازم الـ PDF
    private val pickPdfLauncher = registerForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        if (uri != null) {
            if (isTaskRunning) {
                Toast.makeText(this, "هناك عملية قيد المعالجة، يرجى الانتظار...", Toast.LENGTH_SHORT).show()
                return@registerForActivityResult
            }
            Toast.makeText(this, "جاري ترجمة الملزمة كلمة بكلمة...", Toast.LENGTH_SHORT).show()
            currentJob?.cancel()
            currentJob = lifecycleScope.launch {
                isTaskRunning = true
                tvStatusInfo?.text = "جاري قراءة وترجمة ملزمة الـ PDF سطرياً..."
                val outputFile = pdfEngine.processAndTranslatePdf(uri)
                isTaskRunning = false
                if (outputFile != null) {
                    tvStatusInfo?.text = "اكتملت ترجمة الملزمة بنجاح! تم الحفظ في: \${outputFile.name}"
                    Toast.makeText(this@MainActivity, "تمت ترجمة الملزمة كلمة بكلمة بنجاح!", Toast.LENGTH_LONG).show()
                } else {
                    tvStatusInfo?.text = "تعذر ترجمة ملف الـ PDF."
                    Toast.makeText(this@MainActivity, "خطأ في هيكلة ملف الـ PDF", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        // التهيئة الهندسية للمحركات
        translatorManager = TranslatorManager()
        imageEngine = ExactInterlinearEngine(translatorManager)
        pdfEngine = PdfInterlinearTranslator(this, translatorManager)

        val switchMode = findViewById<Switch>(R.id.switchOnlineMode)
        val btnDownloadModel = findViewById<Button>(R.id.btnDownloadModel)
        val btnCamera = findViewById<Button>(R.id.btnCamera)
        val btnTranslatePdf = findViewById<Button>(R.id.btnTranslatePdf)
        val btnGallery = findViewById<Button?>(R.id.btnGallery)
        ivPreview = findViewById(R.id.ivPreview)
        tvStatusInfo = findViewById(R.id.tvStatusInfo)

        // تأمين الأزرار وعدم تداخل الأحداث
        switchMode.setOnCheckedChangeListener { _, isChecked ->
            translatorManager.isOnlineMode = isChecked
            val modeText = if (isChecked) "وضع السحابي (API متصل)" else "وضع العمل المحلي الأوفلاين (بدون إنترنت)"
            switchMode.text = "الحالة: $modeText"
            Toast.makeText(this, modeText, Toast.LENGTH_SHORT).show()
        }

        btnDownloadModel.setOnClickListener {
            if (isTaskRunning) {
                Toast.makeText(this, "هناك عملية قيد المعالجة، يرجى الانتظار...", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            Toast.makeText(this, "جاري فحص وتثبيت قواعد بيانات المصطلحات الطبية أوفلاين...", Toast.LENGTH_SHORT).show()
            tvStatusInfo?.text = "جاري تنزيل قاموس المصطلحات الطبية ومحرك الترجمة المحلي..."

            currentJob = lifecycleScope.launch {
                isTaskRunning = true
                val success = translatorManager.downloadOfflineModel()
                isTaskRunning = false

                if (success) {
                    tvStatusInfo?.text = "تم تنزيل القاموس المحلي بنجاح! التطبيق جاهز أوفلاين 100%."
                    Toast.makeText(this@MainActivity, "تم دمج القاموس الطبي المحلي بنجاح وأصبح التطبيق مستقلاً تماماً!", Toast.LENGTH_LONG).show()
                } else {
                    tvStatusInfo?.text = "فشل التحميل، يرجى التحقق من اتصال الإنترنت لمرة واحدة."
                    Toast.makeText(this@MainActivity, "فشل التحميل، يرجى التحقق من اتصال الإنترنت لمرة واحدة.", Toast.LENGTH_SHORT).show()
                }
            }
        }

        btnCamera.setOnClickListener {
            if (isTaskRunning) {
                Toast.makeText(this, "يرجى الانتظار، المعالجة جارية...", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            try {
                val takePictureIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                takePictureLauncher.launch(takePictureIntent)
            } catch (e: Exception) {
                Toast.makeText(this, "خطأ في تشغيل الكاميرا: \${e.localizedMessage}", Toast.LENGTH_SHORT).show()
                // فتح المعرض كبديل آمن
                pickImageLauncher.launch("image/*")
            }
        }

        btnGallery?.setOnClickListener {
            if (isTaskRunning) {
                Toast.makeText(this, "يرجى الانتظار، المعالجة جارية...", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            pickImageLauncher.launch("image/*")
        }

        btnTranslatePdf.setOnClickListener {
            if (isTaskRunning) {
                Toast.makeText(this, "يرجى الانتظار، المعالجة جارية...", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            try {
                pickPdfLauncher.launch("application/pdf")
            } catch (e: Exception) {
                Toast.makeText(this, "خطأ في اختيار ملف الـ PDF: \${e.localizedMessage}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun processAndShowInterlinear(originalBitmap: Bitmap) {
        Toast.makeText(this, "جاري معالجة الكلمات وترجمتها سطررياً...", Toast.LENGTH_SHORT).show()
        tvStatusInfo?.text = "جاري التعرف على المصطلحات وترجمة الكلمات سطرياً باللون الأحمر..."

        currentJob?.cancel()
        currentJob = lifecycleScope.launch {
            isTaskRunning = true
            val translatedBitmap = imageEngine.processAndRenderInterlinear(originalBitmap)
            isTaskRunning = false

            if (translatedBitmap != null) {
                ivPreview?.visibility = View.VISIBLE
                ivPreview?.setImageBitmap(translatedBitmap)
                tvStatusInfo?.text = "تمت الترجمة السطرية كلمة بكلمة بنجاح!"
                Toast.makeText(this@MainActivity, "تمت ترجمة الملزمة كلمة بكلمة بنجاح!", Toast.LENGTH_SHORT).show()
            } else {
                tvStatusInfo?.text = "تعذر قراءة النصوص بدقة، حاول تصوير الملازم بوضوح."
                Toast.makeText(this@MainActivity, "تعذر قراءة النصوص بدقة، حاول تصوير الملازم بوضوح", Toast.LENGTH_SHORT).show()
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        currentJob?.cancel()
        translatorManager.close()
    }
}
`;

fs.writeFileSync('android/app/src/main/java/com/example/smartmedicaltranslator/MainActivity.kt', mainActivityCode);
console.log('Saved android/.../MainActivity.kt');

// 3. Update activity_main.xml to have btnCamera and btnTranslatePdf and btnGallery and ivPreview and tvStatusInfo
const xmlLayout = `<?xml version="1.0" encoding="utf-8"?>
<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:fillViewport="true"
    android:background="#F8FAFC">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:padding="20dp"
        android:gravity="top|center_horizontal">

        <!-- العنوان الرئيسي -->
        <TextView
            android:id="@+id/tvAppTitle"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="المترجم الطبي الذكي"
            android:textSize="22sp"
            android:textStyle="bold"
            android:textColor="#0F172A"
            android:layout_marginBottom="4dp" />

        <TextView
            android:id="@+id/tvAppSubtitle"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="ترجمة الملازم سطر بسطر، وتصوير الكلمات، وقاموس طبي شامل أوفلاين"
            android:textSize="13sp"
            android:textColor="#64748B"
            android:layout_marginBottom="16dp" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="إعداد المبرمج / عبدالله غارب"
            android:textSize="12sp"
            android:textStyle="italic"
            android:textColor="#0284C7"
            android:layout_marginBottom="20dp" />

        <!-- بطاقة اختيار الوضع -->
        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:orientation="vertical"
            android:background="#FFFFFF"
            android:padding="16dp"
            android:layout_marginBottom="16dp"
            android:elevation="2dp">

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="حالة اتصال الترجمة"
                android:textSize="14sp"
                android:textStyle="bold"
                android:textColor="#1E293B"
                android:layout_marginBottom="8dp" />

            <Switch
                android:id="@+id/switchOnlineMode"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="الحالة: وضع العمل المحلي الأوفلاين (بدون إنترنت)"
                android:textSize="13sp"
                android:textColor="#334155"
                android:checked="false" />
        </LinearLayout>

        <!-- زر تنزيل الحزمة الأوفلاين -->
        <Button
            android:id="@+id/btnDownloadModel"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="تنزيل حزمة الترجمة والقاموس للعمل أوفلاين"
            android:backgroundTint="#0284C7"
            android:textColor="#FFFFFF"
            android:paddingTop="12dp"
            android:paddingBottom="12dp"
            android:layout_marginBottom="10dp" />

        <!-- زر الكاميرا -->
        <Button
            android:id="@+id/btnCamera"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="تصوير الملزمة بالكاميرا للترجمة السطرية (Exact Interlinear)"
            android:backgroundTint="#4F46E5"
            android:textColor="#FFFFFF"
            android:paddingTop="12dp"
            android:paddingBottom="12dp"
            android:layout_marginBottom="10dp" />

        <!-- زر المعرض -->
        <Button
            android:id="@+id/btnGallery"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="اختيار صورة ملزمة من المعرض"
            android:backgroundTint="#6366F1"
            android:textColor="#FFFFFF"
            android:paddingTop="10dp"
            android:paddingBottom="10dp"
            android:layout_marginBottom="10dp" />

        <!-- زر الـ PDF -->
        <Button
            android:id="@+id/btnTranslatePdf"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="ترجمة ملزمة PDF كلمة بكلمة (iText 7)"
            android:backgroundTint="#059669"
            android:textColor="#FFFFFF"
            android:paddingTop="12dp"
            android:paddingBottom="12dp"
            android:layout_marginBottom="16dp" />

        <!-- شريط الحالة -->
        <TextView
            android:id="@+id/tvStatusInfo"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="التطبيق جاهز للترجمة السطرية وقراءة الملازم الطبية بدقة وسرعة."
            android:textSize="12sp"
            android:textColor="#64748B"
            android:gravity="center"
            android:layout_marginBottom="12dp" />

        <!-- معاينة الصورة المترجمة -->
        <ImageView
            android:id="@+id/ivPreview"
            android:layout_width="match_parent"
            android:layout_height="320dp"
            android:scaleType="fitCenter"
            android:background="#E2E8F0"
            android:contentDescription="معاينة الترجمة السطرية"
            android:visibility="gone"
            android:layout_marginTop="8dp" />

    </LinearLayout>
</ScrollView>
`;

fs.writeFileSync('android/app/src/main/res/layout/activity_main.xml', xmlLayout);
console.log('Saved android/app/src/main/res/layout/activity_main.xml');
