package com.example.smartmedicaltranslator

import android.content.Context
import android.net.Uri
import android.util.Log
import com.itextpdf.io.font.PdfEncodings
import com.itextpdf.io.font.constants.StandardFonts
import com.itextpdf.kernel.colors.DeviceRgb
import com.itextpdf.kernel.font.PdfFont
import com.itextpdf.kernel.font.PdfFontFactory
import com.itextpdf.kernel.pdf.PdfDocument
import com.itextpdf.kernel.pdf.PdfReader
import com.itextpdf.kernel.pdf.PdfWriter
import com.itextpdf.kernel.pdf.canvas.PdfCanvas
import com.itextpdf.kernel.pdf.canvas.parser.EventType
import com.itextpdf.kernel.pdf.canvas.parser.PdfCanvasProcessor
import com.itextpdf.kernel.pdf.canvas.parser.data.IEventData
import com.itextpdf.kernel.pdf.canvas.parser.data.TextRenderInfo
import com.itextpdf.kernel.pdf.canvas.parser.listener.IEventListener
import com.itextpdf.layout.Canvas
import com.itextpdf.layout.element.Paragraph
import com.itextpdf.layout.properties.TextAlignment
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * مترجم ملازم ومستندات الـ PDF سطر بسطر وكلمة بكلمة عبر مكتبة iText 7 ومحرك ML Kit:
 * يحفظ طبقة الصفحة الأصلية بالكامل دون تغيير ويرسم خطاً أحمر أسفل كل كلمة إنجليزية
 * مع طبقة الترجمة العربية الحمراء تحتها مباشرة.
 */
class PdfInterlinearTranslator(
    private val context: Context,
    private val translatorManager: TranslatorManager
) {
    private data class WordBox(
        val text: String,
        val x: Float,
        val y: Float,
        val width: Float,
        val height: Float
    )

    private fun resolveOverlayFont(): PdfFont {
        val candidateFonts = listOf(
            "/system/fonts/NotoNaskhArabic-Regular.ttf",
            "/system/fonts/NotoSansArabic-Regular.ttf",
            "/system/fonts/DroidSansArabic.ttf"
        )
        for (path in candidateFonts) {
            val fontFile = File(path)
            if (fontFile.exists()) {
                return try {
                    PdfFontFactory.createFont(path, PdfEncodings.IDENTITY_H, PdfFontFactory.EmbeddingStrategy.PREFER_EMBEDDED)
                } catch (_: Exception) {
                    continue
                }
            }
        }
        return PdfFontFactory.createFont(StandardFonts.HELVETICA)
    }

    suspend fun processAndTranslatePdf(pdfUri: Uri): File? = withContext(Dispatchers.IO) {
        try {
            val outputFile = File(context.cacheDir, "translated_layered_${System.currentTimeMillis()}.pdf")
            context.contentResolver.openInputStream(pdfUri)?.use { inputStream ->
                val reader = PdfReader(inputStream)
                val writer = PdfWriter(outputFile)
                val pdfDoc = PdfDocument(reader, writer)
                val redColor = DeviceRgb(220, 38, 38)
                val overlayFont = resolveOverlayFont()

                for (pageIndex in 1..pdfDoc.numberOfPages) {
                    val page = pdfDoc.getPage(pageIndex)
                    val detectedBoxes = mutableListOf<WordBox>()

                    // استخراج إحداثيات الكلمات دون تعديل طبقة الصفحة الأصلية
                    val listener = object : IEventListener {
                        override fun eventOccurred(data: IEventData?, type: EventType?) {
                            if (type == EventType.RENDER_TEXT && data is TextRenderInfo) {
                                val raw = data.text?.trim() ?: return
                                if (raw.isEmpty()) return
                                val descent = data.descentLine.boundingRectangle
                                val ascent = data.ascentLine.boundingRectangle
                                val w = maxOf(descent.width, ascent.width, 4f)
                                val h = maxOf(ascent.top - descent.bottom, 6f)
                                detectedBoxes.add(
                                    WordBox(
                                        text = raw,
                                        x = descent.x,
                                        y = descent.y,
                                        width = w,
                                        height = h
                                    )
                                )
                            }
                        }

                        override fun getSupportedEvents(): MutableSet<EventType> =
                            mutableSetOf(EventType.RENDER_TEXT)
                    }

                    PdfCanvasProcessor(listener).processPageContent(page)

                    // طبقة الترجمة الحمراء فوق الصفحة الأصلية مباشرة
                    val pdfCanvas = PdfCanvas(page.newContentStreamAfter(), page.resources, pdfDoc)
                    val layoutCanvas = Canvas(pdfCanvas, page.pageSize)

                    for (wb in detectedBoxes) {
                        val tokens = wb.text.split("\\s+".toRegex()).filter { it.isNotBlank() }
                        val tokenCount = maxOf(1, tokens.size)
                        val slotWidth = wb.width / tokenCount

                        tokens.forEachIndexed { idx, token ->
                            val cleanWord = token.trim()
                            val translated = translatorManager.translateWord(cleanWord)
                            val tokenX = wb.x + (idx * slotWidth)
                            val underlineY = wb.y - 1.2f

                            // 1. رسم خط أحمر تحت الكلمة الإنجليزية مباشرة
                            pdfCanvas.saveState()
                            pdfCanvas.setStrokeColor(redColor)
                            pdfCanvas.setLineWidth(0.75f)
                            pdfCanvas.moveTo(tokenX.toDouble(), underlineY.toDouble())
                            pdfCanvas.lineTo((tokenX + slotWidth).toDouble(), underlineY.toDouble())
                            pdfCanvas.stroke()
                            pdfCanvas.restoreState()

                            // 2. رسم الترجمة العربية الحمراء تحت الخط الأحمر
                            if (translated.isNotBlank() && translated != cleanWord) {
                                val fontSize = (wb.height * 0.55f).coerceIn(4.5f, 8.5f)
                                val centerX = tokenX + (slotWidth / 2f)
                                val labelY = underlineY - (fontSize + 1.2f)
                                if (labelY > 4f) {
                                    val para = Paragraph(translated)
                                        .setFont(overlayFont)
                                        .setFontSize(fontSize)
                                        .setFontColor(redColor)
                                        .setMargin(0f)
                                        .setPadding(0f)
                                    layoutCanvas.showTextAligned(
                                        para,
                                        centerX,
                                        labelY,
                                        TextAlignment.CENTER
                                    )
                                }
                            }
                        }
                    }

                    layoutCanvas.close()
                }
                pdfDoc.close()
            }
            outputFile
        } catch (e: Exception) {
            Log.e("PDF_ENGINE_ERR", "خطأ في ترجمة ملف الـ PDF بالطبقات", e)
            null
        }
    }
}
