# ==============================================================================
# ProGuard / R8 Rules for Smart Medical Translator Android Application
# Optimized for release builds: Code Obfuscation, Shrinking, and Size Optimization
# ==============================================================================

# ------------------------------------------------------------------------------
# 1. Kotlin & Coroutines
# ------------------------------------------------------------------------------
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable
-dontwarn kotlin.**
-keepclassmembers class kotlinx.coroutines.** { *; }

# ------------------------------------------------------------------------------
# 2. Application Domain & Data Models (com.smartmedicaltranslator.app)
# ------------------------------------------------------------------------------
-keep class com.smartmedicaltranslator.app.data.** { *; }
-keepclassmembers class com.smartmedicaltranslator.app.data.** { *; }
-keep class com.smartmedicaltranslator.app.core.** { *; }

# Keep androidx annotation classes
-keep @interface androidx.annotation.Keep
-keep @androidx.annotation.Keep class * { *; }
-keepclassmembers class * {
    @androidx.annotation.Keep *;
}

# ------------------------------------------------------------------------------
# 3. Android Jetpack Compose & Material 3
# ------------------------------------------------------------------------------
-keep class androidx.compose.** { *; }
-keep interface androidx.compose.** { *; }
-dontwarn androidx.compose.**

# ------------------------------------------------------------------------------
# 4. Room Database
# ------------------------------------------------------------------------------
-keep class androidx.room.** { *; }
-keep class * extends androidx.room.RoomDatabase { *; }
-keepclassmembers class * {
    @androidx.room.* <methods>;
    @androidx.room.* <fields>;
}
-dontwarn androidx.room.paging.**

# ------------------------------------------------------------------------------
# 5. Google ML Kit (Text Recognition) & Play Services Tasks
# ------------------------------------------------------------------------------
-keep class com.google.mlkit.** { *; }
-keep interface com.google.mlkit.** { *; }
-keep class com.google.android.gms.tasks.** { *; }
-dontwarn com.google.mlkit.**
-dontwarn com.google.android.gms.**

# ------------------------------------------------------------------------------
# 6. Coil Image Loading
# ------------------------------------------------------------------------------
-keep class coil.** { *; }
-dontwarn coil.**

# ------------------------------------------------------------------------------
# 7. WebView & JavaScript Interface (if utilized)
# ------------------------------------------------------------------------------
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# ------------------------------------------------------------------------------
# 8. R8 / ProGuard Optimization & Mapping
# ------------------------------------------------------------------------------
-repackageclasses ''
-allowaccessmodification
-printmapping proguard-mapping.txt

# ------------------------------------------------------------------------------
# 9. iText 7 PDF Library, SLF4J & Full App Keep Rules (R8 Compatibility)
# ------------------------------------------------------------------------------
-dontwarn org.slf4j.**
-dontwarn com.itextpdf.**
-dontwarn org.bouncycastle.**
-dontwarn java.awt.**
-dontwarn javax.imageio.**
-dontwarn javax.xml.**
-keep class org.slf4j.** { *; }
-keep class com.itextpdf.** { *; }
-keep class com.example.smartmedicaltranslator.** { *; }
-keep class com.smartmedicaltranslator.app.** { *; }
-keepattributes JavascriptInterface
