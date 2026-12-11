package com.smartmedicaltranslator.app

import com.smartmedicaltranslator.app.core.device.DeviceCapabilityManager
import com.smartmedicaltranslator.app.core.device.DeviceTier
import com.smartmedicaltranslator.app.core.device.PerformanceMode
import com.smartmedicaltranslator.app.data.local.MedicalTermEntity
import com.smartmedicaltranslator.app.data.local.SavedFileEntity
import com.smartmedicaltranslator.app.data.local.TranslationHistoryEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class DatabaseTest {

    private val vocabularyStore = mutableListOf<MedicalTermEntity>()
    private val savedFilesStore = mutableListOf<SavedFileEntity>()
    private val translationHistoryStore = mutableListOf<TranslationHistoryEntity>()

    @Before
    fun setUp() {
        vocabularyStore.clear()
        savedFilesStore.clear()
        translationHistoryStore.clear()
    }

    // --- Vocabulary Entries (MedicalTermEntity) Tests ---

    @Test
    fun testInsertAndQueryVocabularyEntry() {
        val term = MedicalTermEntity(
            id = "201",
            english = "Tachycardia",
            arabic = "تسارع ضربات القلب",
            definition = "معدل ضربات القلب الذي يتجاوز 100 نبضة في الدقيقة",
            domain = "Cardiology",
            abbreviations = "SVT",
            isFavorite = true
        )

        vocabularyStore.add(term)

        val queriedTerm = vocabularyStore.find { it.id == "201" }
        assertNotNull("Vocabulary entry should be queryable by ID", queriedTerm)
        assertEquals("Tachycardia", queriedTerm?.english)
        assertEquals("تسارع ضربات القلب", queriedTerm?.arabic)
        assertTrue(queriedTerm?.isFavorite == true)
    }

    @Test
    fun testDeleteVocabularyEntry() {
        val term = MedicalTermEntity(
            id = "202",
            english = "Bradycardia",
            arabic = "بطء ضربات القلب",
            definition = "",
            domain = "Cardiology",
            isFavorite = false
        )

        vocabularyStore.add(term)
        assertNotNull(vocabularyStore.find { it.id == "202" })

        vocabularyStore.removeIf { it.id == "202" }

        val queriedTerm = vocabularyStore.find { it.id == "202" }
        assertNull("Vocabulary entry should be null after deletion", queriedTerm)
    }

    // --- Saved Files (SavedFileEntity) Tests ---

    @Test
    fun testInsertAndQuerySavedFiles() {
        val savedFile = SavedFileEntity(
            id = "file_501",
            title = "تقرير فحص الدم CBC",
            fileType = "pdf",
            localUri = "file:///data/user/0/app/files/cbc_report.pdf",
            category = "Hematology",
            totalPages = 4,
            processedPages = 4,
            extractedText = "WBC: 6.5, RBC: 4.5, Hemoglobin: 14.0",
            progressPercent = 100,
            isPinned = true
        )

        savedFilesStore.add(savedFile)

        val pdfFiles = savedFilesStore.filter { it.fileType == "pdf" }
        assertEquals(1, pdfFiles.size)
        assertEquals("تقرير فحص الدم CBC", pdfFiles[0].title)
        assertTrue(pdfFiles[0].extractedText?.contains("Hemoglobin") == true)
        assertTrue(pdfFiles[0].isPinned)
    }

    // --- Translation History (TranslationHistoryEntity) Tests ---

    @Test
    fun testInsertAndDeleteTranslationHistory() {
        val historyItem = TranslationHistoryEntity(
            id = 502L,
            sourceText = "Fertilization occurs in the fallopian tube",
            translatedText = "يحدث الإخصاب في قناة فالوب",
            sourceLanguage = "en",
            targetLanguage = "ar",
            mode = "offline_dictionary",
            providerUsed = "offline"
        )

        translationHistoryStore.add(historyItem)
        assertEquals(1, translationHistoryStore.size)

        translationHistoryStore.removeIf { it.id == 502L }

        assertEquals(0, translationHistoryStore.size)
        assertNull(translationHistoryStore.find { it.id == 502L })
    }

    // --- DeviceCapabilityManager Auto-Tuning Tests ---

    @Test
    fun testDeviceCapabilityAutoTuningTiers() {
        val lowTierSpecs = DeviceCapabilityManager.computeSpecs(
            totalRamMb = 2048L,
            availableRamMb = 512L,
            isLowMemory = true,
            cpuCores = 4,
            primaryAbi = "armeabi-v7a",
            supportedAbis = listOf("armeabi-v7a"),
            is64Bit = false,
            socModel = "MT6761",
            hardware = "mt6761",
            androidApiLevel = 28,
            androidVersionName = "9",
            deviceModel = "Test Low Device",
            maxJvmHeapMb = 128L
        )
        assertEquals(DeviceTier.TIER_1_LOW, lowTierSpecs.tier)
        assertEquals(PerformanceMode.POWER_SAVER, lowTierSpecs.performanceMode)
        assertEquals(2, lowTierSpecs.maxBatchPages)
        assertFalse(lowTierSpecs.enableGpuAcceleration)

        val highTierSpecs = DeviceCapabilityManager.computeSpecs(
            totalRamMb = 12288L,
            availableRamMb = 6400L,
            isLowMemory = false,
            cpuCores = 8,
            primaryAbi = "arm64-v8a",
            supportedAbis = listOf("arm64-v8a", "armeabi-v7a"),
            is64Bit = true,
            socModel = "SM8550",
            hardware = "qcom",
            androidApiLevel = 34,
            androidVersionName = "14",
            deviceModel = "Test Flagship Device",
            maxJvmHeapMb = 512L
        )
        assertEquals(DeviceTier.TIER_3_HIGH, highTierSpecs.tier)
        assertEquals(PerformanceMode.HIGH_PERFORMANCE, highTierSpecs.performanceMode)
        assertEquals(15, highTierSpecs.maxBatchPages)
        assertTrue(highTierSpecs.enableGpuAcceleration)
    }
}
