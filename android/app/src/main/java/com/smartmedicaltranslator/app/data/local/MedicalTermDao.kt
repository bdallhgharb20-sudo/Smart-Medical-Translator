package com.smartmedicaltranslator.app.data.local

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface MedicalTermDao {
    @Query("SELECT * FROM medical_terms ORDER BY english ASC")
    fun getAllTerms(): Flow<List<MedicalTermEntity>>

    @Query("SELECT * FROM medical_terms WHERE domain = :domain ORDER BY english ASC")
    fun getTermsByDomain(domain: String): Flow<List<MedicalTermEntity>>

    @Query("SELECT * FROM medical_terms WHERE isFavorite = 1 ORDER BY english ASC")
    fun getFavoriteTerms(): Flow<List<MedicalTermEntity>>

    @Query(
        """
        SELECT * FROM medical_terms
        WHERE english LIKE '%' || :query || '%'
           OR arabic LIKE '%' || :query || '%'
           OR IFNULL(abbreviations, '') LIKE '%' || :query || '%'
           OR IFNULL(synonyms, '') LIKE '%' || :query || '%'
        ORDER BY english ASC
        """
    )
    fun searchTerms(query: String): Flow<List<MedicalTermEntity>>

    @Query("SELECT * FROM medical_terms WHERE id = :termId LIMIT 1")
    suspend fun getTermById(termId: String): MedicalTermEntity?

    @Query("SELECT * FROM medical_terms WHERE LOWER(english) = LOWER(:englishWord) LIMIT 1")
    suspend fun getTermByEnglishExact(englishWord: String): MedicalTermEntity?

    @Query("SELECT COUNT(*) FROM medical_terms")
    suspend fun getTermsCount(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTerm(term: MedicalTermEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(terms: List<MedicalTermEntity>)

    @Update
    suspend fun updateTerm(term: MedicalTermEntity)

    @Query("UPDATE medical_terms SET isFavorite = :isFavorite, updatedAt = :updatedAt WHERE id = :termId")
    suspend fun setFavorite(termId: String, isFavorite: Boolean, updatedAt: Long = System.currentTimeMillis())

    @Query("DELETE FROM medical_terms WHERE id = :termId")
    suspend fun deleteTermById(termId: String)

    @Query("DELETE FROM medical_terms")
    suspend fun clearAll()
}
