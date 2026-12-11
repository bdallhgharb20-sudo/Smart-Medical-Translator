package com.smartmedicaltranslator.app.ui

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Button
import android.widget.Switch
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.smartmedicaltranslator.app.R
import com.smartmedicaltranslator.app.core.pdf.PdfWordProcessor
import com.smartmedicaltranslator.app.core.translation.TranslatorManager
import kotlinx.coroutines.launch

class TraditionalMainActivity : AppCompatActivity() {

    private lateinit var translatorManager: TranslatorManager
    private lateinit var pdfProcessor: PdfWordProcessor

    private val pickPdfLauncher = registerForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        if (uri != null) {
            lifecycleScope.launch {
                Toast.makeText(this@TraditionalMainActivity, "جاري ترجمة الملزمة كلمة بكلمة...", Toast.LENGTH_SHORT).show()
                val isSuccess = pdfProcessor.processAndTranslatePdfWordByWord(uri)
                if (isSuccess) {
                    Toast.makeText(this@TraditionalMainActivity, "تمت ترجمة الملزمة بنجاح!", Toast.LENGTH_LONG).show()
                } else {
                    Toast.makeText(this@TraditionalMainActivity, "حدث خطأ أثناء معالجة ملف الـ PDF.", Toast.LENGTH_SHORT).show()
                }
            }
        } else {
            Toast.makeText(this, "لم يتم اختيار أي ملف.", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        translatorManager = TranslatorManager()
        pdfProcessor = PdfWordProcessor(translatorManager, this)

        val switchMode = findViewById<Switch>(R.id.switchOnlineMode)
        val btnDownloadModel = findViewById<Button>(R.id.btnDownloadModel)
        val btnTranslatePdf = findViewById<Button>(R.id.btnTranslatePdf)

        switchMode.setOnCheckedChangeListener { _, isChecked ->
            translatorManager.isOnlineMode = isChecked
            val mode = if (isChecked) "أونلاين (سحابي)" else "أوفلاين (بدون إنترنت)"
            switchMode.text = "الوضع الحالي: $mode"
            Toast.makeText(this, "تم التبديل إلى وضع $mode", Toast.LENGTH_SHORT).show()
        }

        btnDownloadModel.setOnClickListener {
            Toast.makeText(this, "جاري التنزيل، يرجى الانتظار...", Toast.LENGTH_SHORT).show()
            lifecycleScope.launch {
                val success = translatorManager.downloadOfflineModel()
                if (success) {
                    Toast.makeText(this@TraditionalMainActivity, "تم التنزيل! التطبيق جاهز للعمل أوفلاين.", Toast.LENGTH_LONG).show()
                } else {
                    Toast.makeText(this@TraditionalMainActivity, "فشل التنزيل، تحقق من الشبكة.", Toast.LENGTH_SHORT).show()
                }
            }
        }

        btnTranslatePdf.setOnClickListener {
            try {
                pickPdfLauncher.launch("application/pdf")
            } catch (e: Exception) {
                lifecycleScope.launch {
                    Toast.makeText(this@TraditionalMainActivity, "جاري معالجة العينة التجريبية للملزمة...", Toast.LENGTH_SHORT).show()
                    val dummyUri = Uri.EMPTY
                    val isSuccess = pdfProcessor.processAndTranslatePdfWordByWord(dummyUri)
                    if (isSuccess) {
                        Toast.makeText(this@TraditionalMainActivity, "تمت ترجمة الملزمة بنجاح!", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        translatorManager.close()
    }
}
