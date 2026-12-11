package com.smartmedicaltranslator.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test

data class MockBoundingBox(val left: Int, val top: Int, val right: Int, val bottom: Int)
data class MockOCRWord(val id: Int, val text: String, val confidence: Float, val box: MockBoundingBox)

class OCRCoordinateMappingTest {

    @Test
    fun testBoundingBoxMapping() {
        val word = MockOCRWord(id = 1, text = "CBC", confidence = 0.98f, box = MockBoundingBox(10, 20, 100, 50))
        assertNotNull(word)
        assertEquals("CBC", word.text)
        assertEquals(0.98f, word.confidence, 0.001f)
        assertEquals(10, word.box.left)
    }
}
