package com.smartmedicaltranslator.app.data.local

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface TranslationHistoryDao {
    @Query("SELECT * FROM translation_history ORDER BY timestamp DESC LIMIT :limit")
    fun getRecentHistory(limit: Int = 100): Flow<List<TranslationHistoryEntity>>

    @Query("SELECT * FROM translation_history WHERE isBookmarked = 1 ORDER BY timestamp DESC")
    fun getBookmarkedHistory(): Flow<List<TranslationHistoryEntity>>

    @Query(
        """
        SELECT * FROM translation_history
        WHERE sourceText LIKE '%' || :query || '%'
           OR translatedText LIKE '%' || :query || '%'
        ORDER BY timestamp DESC
        """
    )
    fun searchHistory(query: String): Flow<List<TranslationHistoryEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertEntry(entry: TranslationHistoryEntity): Long

    @Query("UPDATE translation_history SET isBookmarked = :isBookmarked WHERE id = :entryId")
    suspend fun setBookmarked(entryId: Long, isBookmarked: Boolean)

    @Query("DELETE FROM translation_history WHERE id = :entryId")
    suspend fun deleteById(entryId: Long)

    @Query("DELETE FROM translation_history WHERE isBookmarked = 0")
    suspend fun clearNonBookmarked()
}
