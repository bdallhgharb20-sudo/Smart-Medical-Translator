package com.example.smartmedicaltranslator

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.util.Log
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.tasks.await

/**
 * محرك ترجمة الصور والمخططات الطبية
 * يقوم بالتعرف الضوئي على النصوص (OCR) عبر Google ML Kit Vision
 * وترجمة الكلمات الطبية فورياً (أوفلاين أو أونلاين عبر TranslatorManager)
 * ورسم الترجمة التوضيحية فوق الكلمات الأصلية بدقة تامة.
 */
class ImageTranslationEngine(private val translatorManager: TranslatorManager) {

    private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    suspend fun translateAndOverlayWords(bitmap: Bitmap): Bitmap? {
        return try {
            val image = InputImage.fromBitmap(bitmap, 0)
            val visionText = recognizer.process(image).await()

            // إنشاء نسخة قابلة للتعديل من الصورة للرسم فوقها
            val mutableBitmap = bitmap.copy(Bitmap.Config.ARGB_8888, true)
            val canvas = Canvas(mutableBitmap)

            val paint = Paint().apply {
                color = Color.parseColor("#DC2626") // لون الترجمة التوضيحية
                textSize = 34f
                isAntiAlias = true
                style = Paint.Style.FILL
                isFakeBoldText = true
            }

            val bgPaint = Paint().apply {
                color = Color.argb(220, 255, 255, 255) // خلفية بيضاء شبه شفافة للنص المترجم
                style = Paint.Style.FILL
            }

            for (block in visionText.textBlocks) {
                for (line in block.lines) {
                    for (element in line.elements) {
                        val word = element.text
                        val box = element.boundingBox ?: continue

                        // ترجمة الكلمة فورياً (أوفلاين أو أونلاين عبر TranslatorManager)
                        val translatedWord = translatorManager.translateWord(word)

                        // رسم خلفية صغيرة فوق النص الأصلي
                        val textWidth = paint.measureText(translatedWord)
                        val textHeight = paint.textSize
                        val left = box.left.toFloat()
                        val top = (box.top - textHeight - 4f).coerceAtLeast(0f)
                        val right = (box.left + textWidth + 8f).coerceAtMost(mutableBitmap.width.toFloat())
                        val bottom = box.top.toFloat()

                        canvas.drawRect(left, top, right, bottom, bgPaint)

                        // رسم الكلمة المترجمة فوق الكلمة الإنجليزية مباشرة
                        canvas.drawText(
                            translatedWord,
                            box.left.toFloat(),
                            (box.top - 4f).coerceAtLeast(textHeight),
                            paint
                        )
                    }
                }
            }

            mutableBitmap
        } catch (e: Exception) {
            Log.e("IMAGE_TRANSLATE_ERR", "خطأ في معالجة وترجمة الصورة", e)
            null
        }
    }
}
