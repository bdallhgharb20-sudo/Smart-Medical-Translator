package com.example.smartmedicaltranslator

import com.smartmedicaltranslator.app.R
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
                Toast.makeText(this, "تعذر قراءة الصورة المختارة: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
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
                    tvStatusInfo?.text = "اكتملت ترجمة الملزمة بنجاح! تم الحفظ في: ${outputFile.name}"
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
                Toast.makeText(this, "خطأ في تشغيل الكاميرا: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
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
                Toast.makeText(this, "خطأ في اختيار ملف الـ PDF: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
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
