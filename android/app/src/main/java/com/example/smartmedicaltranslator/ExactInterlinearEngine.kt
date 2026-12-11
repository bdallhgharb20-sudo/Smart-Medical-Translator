package com.example.smartmedicaltranslator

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

                // إعداد قلم رسم الترجمة العربية باللون الأحمر الواضح والخط العريض
                val arabicPaint = Paint().apply {
                    color = Color.parseColor("#D32F2F") // أحمر واضح ساطع
                    textSize = 22f
                    isFakeBoldText = true
                    isAntiAlias = true
                    style = Paint.Style.FILL
                    textAlign = Paint.Align.CENTER
                }
                val arrowPaint = Paint().apply {
                    color = Color.parseColor("#D32F2F")
                    strokeWidth = 3f
                    style = Paint.Style.STROKE
                    isAntiAlias = true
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
