package com.smartmedicaltranslator.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TranslationLogicTest {

    private val sampleDictionary = mapOf(
        "wbc" to "كريات الدم البيضاء",
        "rbc" to "كريات الدم الحمراء",
        "endometrial" to "بطانة الرحم",
        "fertilization" to "الإخصاب",
        "hemoglobin" to "هيموجلوبين"
    )

    /**
     * Pre-Gemini text preprocessing: cleans OCR raw output, removes noise and special symbols
     */
    private fun preprocessOcrText(rawOcrText: String): List<String> {
        return rawOcrText
            .split(Regex("\\s+"))
            .map { it.replace(Regex("[^a-zA-Z0-9]"), "").lowercase().trim() }
            .filter { it.isNotEmpty() }
    }

    /**
     * Post-Gemini validation filter: verifies that Gemini returned translations only match
     * tokens present in the original OCR text, preventing hallucinated terms.
     */
    private fun validateAndFilterGeminiResponse(
        ocrTokens: List<String>,
        geminiTranslations: Map<String, String>
    ): Map<String, String> {
        val ocrSet = ocrTokens.map { it.lowercase() }.toSet()
        return geminiTranslations.filterKeys { candidateKey ->
            ocrSet.contains(candidateKey.lowercase())
        }
    }

    @Test
    fun testPreGeminiTextPreprocessing() {
        val rawOcrInput = "WBC: 7.5, RBC# 4.8, Endometrial! "
        val processedTokens = preprocessOcrText(rawOcrInput)

        assertNotNull("Processed tokens should not be null", processedTokens)
        assertEquals(5, processedTokens.size)
        assertTrue("Tokens must contain 'wbc'", processedTokens.contains("wbc"))
        assertTrue("Tokens must contain 'rbc'", processedTokens.contains("rbc"))
        assertTrue("Tokens must contain 'endometrial'", processedTokens.contains("endometrial"))
    }

    @Test
    fun testPostGeminiAntiHallucinationValidation() {
        val ocrTokens = listOf("wbc", "rbc", "endometrial")
        
        // Simulated Gemini API output containing valid terms + 1 hallucinated term ('fertilization' not in OCR)
        val geminiRawOutput = mapOf(
            "wbc" to "كريات الدم البيضاء",
            "rbc" to "كريات الدم الحمراء",
            "endometrial" to "بطانة الرحم",
            "fertilization" to "الإخصاب" // Hallucinated term
        )

        val validatedTranslations = validateAndFilterGeminiResponse(ocrTokens, geminiRawOutput)

        assertEquals("Validated translations should filter out terms not detected in OCR", 3, validatedTranslations.size)
        assertTrue("Valid token 'wbc' must exist", validatedTranslations.containsKey("wbc"))
        assertFalse("Hallucinated token 'fertilization' must be rejected", validatedTranslations.containsKey("fertilization"))
    }

    @Test
    fun testValidMedicalTermTranslation() {
        val input = "Endometrial"
        val expected = "بطانة الرحم"
        val actual = sampleDictionary[input.lowercase()]

        assertNotNull("Translation result should not be null", actual)
        assertEquals("Translation for Endometrial should match expected Arabic term", expected, actual)
    }
}
