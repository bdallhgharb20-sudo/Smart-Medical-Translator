package com.smartmedicaltranslator.app.core.ocr

import android.graphics.Bitmap
import android.graphics.Rect
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

/**
 * Data class representing the raw diagnostic telemetry output from Google ML Kit Text Recognition
 * emitted immediately before any medical translation or dictionary processing begins.
 */
data class OCRRawDiagnosticData(
    val blockCount: Int,
    val lineCount: Int,
    val wordCount: Int,
    val averageConfidence: Float,
    val timestamp: Long = System.currentTimeMillis(),
    val message: String = "[ML Kit Diagnostic] Detected $blockCount blocks, $lineCount lines, $wordCount words (Avg Conf: ${averageConfidence}%)"
)

/**
 * Text element representing an extracted token with exact BoundingBox coordinates
 */
data class DetectedTextElement(
    val id: Int,
    val text: String,
    val boundingBox: Rect,
    val confidence: Float,
    val blockIndex: Int,
    val lineIndex: Int,
    val passSource: String = "Google_ML_Kit_Latin"
)

/**
 * ImageProcessor: Native Android OCR engine built on Google ML Kit Text Recognition.
 * Extracts text blocks, lines, and elements with precise bounding boxes and emits
 * raw diagnostic statistics directly to the UI before any medical translation begins.
 */
class ImageProcessor(
    private val onDiagnosticLogged: ((OCRRawDiagnosticData) -> Unit)? = null
) {
    private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    /**
     * Processes an image bitmap with Google ML Kit Text Recognition.
     * Emits raw diagnostic data (blocks, lines, confidence) before translation.
     */
    fun processImage(
        bitmap: Bitmap,
        onSuccess: (List<DetectedTextElement>, OCRRawDiagnosticData) -> Unit,
        onError: (Exception) -> Unit
    ) {
        val image = InputImage.fromBitmap(bitmap, 0)

        recognizer.process(image)
            .addOnSuccessListener { visionText ->
                val blocks = visionText.textBlocks
                val blockCount = blocks.size
                var lineCount = 0
                var wordCount = 0
                var totalConfidence = 0.0f
                var elementId = 1

                val detectedElements = mutableListOf<DetectedTextElement>()

                for ((bIdx, block) in blocks.withIndex()) {
                    for ((lIdx, line) in block.lines.withIndex()) {
                        lineCount++
                        for (element in line.elements) {
                            wordCount++
                            val conf = element.confidence ?: 0.90f
                            totalConfidence += conf
                            val box = element.boundingBox ?: Rect(0, 0, 100, 30)

                            detectedElements.add(
                                DetectedTextElement(
                                    id = elementId++,
                                    text = element.text,
                                    boundingBox = box,
                                    confidence = conf,
                                    blockIndex = bIdx,
                                    lineIndex = lIdx
                                )
                            )
                        }
                    }
                }

                val avgConfidence = if (wordCount > 0) (totalConfidence / wordCount) * 100f else 0f

                // Raw Diagnostic Logging directly BEFORE any translation begins
                val diagnostic = OCRRawDiagnosticData(
                    blockCount = blockCount,
                    lineCount = lineCount,
                    wordCount = wordCount,
                    averageConfidence = avgConfidence
                )

                // Dispatch diagnostic directly to UI listener immediately
                onDiagnosticLogged?.invoke(diagnostic)

                // Proceed with successful elements and raw telemetry
                onSuccess(detectedElements, diagnostic)
            }
            .addOnFailureListener { exception ->
                onError(exception)
            }
    }

    /**
     * Closes the underlying ML Kit TextRecognizer client
     */
    fun close() {
        recognizer.close()
    }
}
