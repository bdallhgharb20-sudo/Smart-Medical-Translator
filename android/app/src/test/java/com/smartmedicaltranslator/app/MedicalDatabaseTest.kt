package com.smartmedicaltranslator.app

import com.smartmedicaltranslator.app.data.local.MedicalTermEntity
import com.smartmedicaltranslator.app.data.repository.MedicalDictionaryRepository
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MedicalDatabaseTest {

    @Test
    fun testMedicalTermEntityCreation() {
        val term = MedicalTermEntity(
            id = "1",
            english = "Anemia",
            arabic = "فقر الدم",
            definition = "حالة ينخفض فيها تركيز الهيموجلوبين في الدم",
            domain = "Hematology",
            isFavorite = false
        )

        assertNotNull("Term entity should not be null", term)
        assertEquals("1", term.id)
        assertEquals("Anemia", term.english)
        assertEquals("فقر الدم", term.arabic)
        assertEquals("Hematology", term.domain)
        assertFalse(term.isFavorite)
    }

    @Test
    fun testTermSearchFilter() {
        val mockDatabaseList = listOf(
            MedicalTermEntity("1", "Anemia", "فقر الدم", "شرح فقر الدم", "Hematology", isFavorite = false),
            MedicalTermEntity("2", "Leukemia", "ابيضاض الدم", "شرح سرطان الدم", "Oncology", isFavorite = true),
            MedicalTermEntity("3", "Cardiomyopathy", "اعتلال عضلة القلب", "شرح اعتلال عضلة القلب", "Cardiology", isFavorite = false)
        )

        val searchQuery = "anemia"
        val filteredResults = mockDatabaseList.filter {
            it.english.lowercase().contains(searchQuery.lowercase()) ||
                it.arabic.contains(searchQuery)
        }

        assertEquals(1, filteredResults.size)
        assertEquals("Anemia", filteredResults[0].english)
    }

    @Test
    fun testFavoriteToggleLogic() {
        val term = MedicalTermEntity("1", "Diabetes", "داء السكري", "", "Endocrinology", isFavorite = false)
        val updatedTerm = term.copy(isFavorite = !term.isFavorite)

        assertTrue("Favorite status should be toggled to true", updatedTerm.isFavorite)
    }

    @Test
    fun testOfflineSeedsPresent() {
        val categories = MedicalDictionaryRepository.defaultCategoriesSeed()
        val terms = MedicalDictionaryRepository.defaultMedicalTermsSeed()
        assertTrue(categories.isNotEmpty())
        assertTrue(terms.any { it.english == "Cardiomegaly" && it.arabic == "تضخم القلب" })
    }
}
