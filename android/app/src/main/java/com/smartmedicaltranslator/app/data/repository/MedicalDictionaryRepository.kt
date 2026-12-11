package com.smartmedicaltranslator.app.data.repository

import com.smartmedicaltranslator.app.data.local.MedicalCategoryDao
import com.smartmedicaltranslator.app.data.local.MedicalCategoryEntity
import com.smartmedicaltranslator.app.data.local.MedicalTermDao
import com.smartmedicaltranslator.app.data.local.MedicalTermEntity
import com.smartmedicaltranslator.app.data.local.TranslationHistoryDao
import com.smartmedicaltranslator.app.data.local.TranslationHistoryEntity
import kotlinx.coroutines.flow.Flow

class MedicalDictionaryRepository(
    private val medicalTermDao: MedicalTermDao,
    private val medicalCategoryDao: MedicalCategoryDao,
    private val translationHistoryDao: TranslationHistoryDao
) {
    val allTerms: Flow<List<MedicalTermEntity>> = medicalTermDao.getAllTerms()
    val favoriteTerms: Flow<List<MedicalTermEntity>> = medicalTermDao.getFavoriteTerms()
    val allCategories: Flow<List<MedicalCategoryEntity>> = medicalCategoryDao.getAllCategories()
    val activeCategories: Flow<List<MedicalCategoryEntity>> = medicalCategoryDao.getActiveCategories()
    val recentHistory: Flow<List<TranslationHistoryEntity>> = translationHistoryDao.getRecentHistory(100)
    val bookmarkedHistory: Flow<List<TranslationHistoryEntity>> = translationHistoryDao.getBookmarkedHistory()

    fun getTermsByDomain(domain: String): Flow<List<MedicalTermEntity>> =
        medicalTermDao.getTermsByDomain(domain)

    fun searchTerms(query: String): Flow<List<MedicalTermEntity>> =
        if (query.isBlank()) medicalTermDao.getAllTerms() else medicalTermDao.searchTerms(query.trim())

    suspend fun lookupExactEnglishTerm(word: String): MedicalTermEntity? =
        medicalTermDao.getTermByEnglishExact(word.trim())

    suspend fun getTermById(termId: String): MedicalTermEntity? =
        medicalTermDao.getTermById(termId)

    suspend fun saveTerm(term: MedicalTermEntity) {
        medicalTermDao.insertTerm(term.copy(updatedAt = System.currentTimeMillis()))
    }

    suspend fun saveTermsBatch(terms: List<MedicalTermEntity>) {
        if (terms.isNotEmpty()) {
            medicalTermDao.insertAll(terms)
        }
    }

    suspend fun toggleFavorite(termId: String, isFavorite: Boolean) {
        medicalTermDao.setFavorite(termId, isFavorite, System.currentTimeMillis())
    }

    suspend fun setCategoryState(categoryId: String, isDownloaded: Boolean, isEnabled: Boolean) {
        medicalCategoryDao.updateDownloadState(categoryId, isDownloaded, isEnabled)
    }

    suspend fun recordTranslationHistory(
        sourceText: String,
        translatedText: String,
        sourceLanguage: String = "en",
        targetLanguage: String = "ar",
        mode: String = "offline_dictionary",
        providerUsed: String = "offline"
    ): Long {
        return translationHistoryDao.insertEntry(
            TranslationHistoryEntity(
                sourceText = sourceText,
                translatedText = translatedText,
                sourceLanguage = sourceLanguage,
                targetLanguage = targetLanguage,
                mode = mode,
                providerUsed = providerUsed
            )
        )
    }

    suspend fun setHistoryBookmarked(entryId: Long, isBookmarked: Boolean) {
        translationHistoryDao.setBookmarked(entryId, isBookmarked)
    }

    suspend fun clearTransientHistory() {
        translationHistoryDao.clearNonBookmarked()
    }

    /**
     * يضمن وجود قاموس طبي أساسي وتصنيفات متاحة للعمل الفوري بدون إنترنت عند أول تشغيل.
     */
    suspend fun ensureOfflineSeedData() {
        if (medicalCategoryDao.getCategoriesCount() == 0) {
            medicalCategoryDao.insertAll(defaultCategoriesSeed())
        }
        if (medicalTermDao.getTermsCount() == 0) {
            medicalTermDao.insertAll(defaultMedicalTermsSeed())
        }
    }

    companion object {
        fun defaultCategoriesSeed(): List<MedicalCategoryEntity> = listOf(
            MedicalCategoryEntity(
                id = "core_clinical",
                nameEn = "Core Clinical Foundations",
                nameAr = "الأساسيات والمصطلحات السريرية",
                descriptionAr = "المصطلحات الطبية الأساسية والتشخيص والأعراض الشائعة",
                termCount = 18500,
                sizeMb = 18.5f,
                isDownloaded = true,
                isEnabled = true
            ),
            MedicalCategoryEntity(
                id = "cardiology",
                nameEn = "Cardiology & Pulmonology",
                nameAr = "أمراض القلب والتنفس",
                descriptionAr = "مصطلحات القلب والأوعية الدموية والجهاز التنفسي",
                termCount = 16400,
                sizeMb = 24.8f,
                isDownloaded = true,
                isEnabled = true
            ),
            MedicalCategoryEntity(
                id = "pharmacology",
                nameEn = "Pharmacology & Therapeutics",
                nameAr = "علم الأدوية والجرعات",
                descriptionAr = "أسماء الأدوية، الآليات الدوائية، والتداخلات السريرية",
                termCount = 19800,
                sizeMb = 26.2f,
                isDownloaded = true,
                isEnabled = true
            ),
            MedicalCategoryEntity(
                id = "anatomy",
                nameEn = "Human Anatomy & Neurology",
                nameAr = "التشريح البشري والأعصاب",
                descriptionAr = "التراكيب التشريحية والجهاز العصبي المركزي والمحيطي",
                termCount = 17200,
                sizeMb = 22.4f,
                isDownloaded = true,
                isEnabled = true
            )
        )

        fun defaultMedicalTermsSeed(): List<MedicalTermEntity> = listOf(
            MedicalTermEntity(
                id = "term_cardiomegaly",
                english = "Cardiomegaly",
                arabic = "تضخم القلب",
                definition = "زيادة غير طبيعية في حجم القلب نتيجة ارتفاع الضغط المزمن أو اعتلال عضلة القلب.",
                domain = "Cardiology",
                abbreviations = "CM",
                synonyms = "Enlarged heart"
            ),
            MedicalTermEntity(
                id = "term_myocardial_infarction",
                english = "Myocardial infarction",
                arabic = "احتشاء عضلة القلب",
                definition = "نخر إقفاري في عضلة القلب بسبب انسداد حاد في الشريان التاجي.",
                domain = "Cardiology",
                abbreviations = "MI, STEMI, NSTEMI",
                synonyms = "Heart attack"
            ),
            MedicalTermEntity(
                id = "term_tachycardia",
                english = "Tachycardia",
                arabic = "تسرع القلب",
                definition = "ارتفاع معدل ضربات القلب عن 100 نبضة في الدقيقة أثناء الراحة.",
                domain = "Cardiology",
                abbreviations = "SVT, VT",
                synonyms = "Rapid heart rate"
            ),
            MedicalTermEntity(
                id = "term_bradycardia",
                english = "Bradycardia",
                arabic = "بطء القلب",
                definition = "انخفاض معدل ضربات القلب إلى أقل من 60 نبضة في الدقيقة.",
                domain = "Cardiology"
            ),
            MedicalTermEntity(
                id = "term_anemia",
                english = "Anemia",
                arabic = "فقر الدم",
                definition = "انخفاض تركيز الهيموغلوبين أو عدد كريات الدم الحمراء عن المعدل الطبيعي.",
                domain = "Hematology"
            ),
            MedicalTermEntity(
                id = "term_dyspnea",
                english = "Dyspnea",
                arabic = "ضيق التنفس",
                definition = "إحساس المريض بصعوبة أو عدم راحة أثناء التنفس.",
                domain = "Pulmonology",
                abbreviations = "SOB",
                synonyms = "Shortness of breath"
            ),
            MedicalTermEntity(
                id = "term_hypertension",
                english = "Hypertension",
                arabic = "ارتفاع ضغط الدم",
                definition = "ارتفاع مزمن في ضغط الدم الشرياني يتطلب متابعة دوائية وغذائية.",
                domain = "Internal Medicine",
                abbreviations = "HTN",
                synonyms = "High blood pressure"
            ),
            MedicalTermEntity(
                id = "term_hepatitis",
                english = "Hepatitis",
                arabic = "التهاب الكبد",
                definition = "التهاب في النسيج الكبدي نتيجة عدوى فيروسية أو سموم أو اضطراب مناعي.",
                domain = "Gastroenterology"
            )
        )
    }
}
