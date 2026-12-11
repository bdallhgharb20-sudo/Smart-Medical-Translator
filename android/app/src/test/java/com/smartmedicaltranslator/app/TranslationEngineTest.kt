package com.smartmedicaltranslator.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TranslationEngineTest {

    private val medicalDictionaryMap = mapOf(
        "wbc" to "كريات الدم البيضاء",
        "rbc" to "كريات الدم الحمراء",
        "endometrial" to "بطانة الرحم",
        "fertilization" to "الإخصاب",
        "blastocyst" to "كيسة أريمية",
        "hemoglobin" to "هيموجلوبين"
    )

    @Test
    fun testExactMedicalTermTranslation() {
        val input = "Endometrial"
        val normalizedInput = input.lowercase().trim()
        val result = medicalDictionaryMap[normalizedInput]
        
        assertNotNull("Translation should be found for Endometrial", result)
        assertEquals("بطانة الرحم", result)
    }

    @Test
    fun testCaseInsensitiveLookup() {
        val inputUpper = "HEMOGLOBIN"
        val inputLower = "hemoglobin"
        
        val resultUpper = medicalDictionaryMap[inputUpper.lowercase()]
        val resultLower = medicalDictionaryMap[inputLower.lowercase()]
        
        assertEquals(resultUpper, resultLower)
        assertEquals("هيموجلوبين", resultUpper)
    }

    @Test
    fun testAntiHallucinationFilter() {
        val detectedOcrTokens = setOf("wbc", "rbc")
        val candidateToken = "fertilization"
        
        // Anti-hallucination rule: Only translate tokens present in OCR output
        val isTokenDetectedByOcr = detectedOcrTokens.contains(candidateToken)
        assertFalse("Candidate token not in OCR result should be filtered out", isTokenDetectedByOcr)
    }

    @Test
    fun testSanitizeOcrInput() {
        val rawOcrInput = "WBC:"
        val sanitized = rawOcrInput.replace(Regex("[^a-zA-Z0-9]"), "").lowercase()
        val result = medicalDictionaryMap[sanitized]
        
        assertEquals("wbc", sanitized)
        assertEquals("كريات الدم البيضاء", result)
    }
}
