with open('src/core/android/androidProjectFiles.ts', 'r', encoding='utf-8') as f:
    s = f.read()

# Update ExactInterlinearEngine.kt description and code inside androidProjectFiles.ts
target_code = """                // إعداد قلم رسم الترجمة العربية (اللون الأحمر المخصص للترجمة السطرية)
                val arabicPaint = Paint().apply {
                    color = Color.parseColor("#9C0006") // لون أحمر طبي واضح
                    textSize = 20f
                    isAntiAlias = true
                    style = Paint.Style.FILL
                    textAlign = Paint.Align.CENTER
                }"""

new_code = """                // إعداد قلم رسم الترجمة العربية والأسهم (لون أحمر طبي ساطع وواضح ومميز)
                val arabicPaint = Paint().apply {
                    color = Color.parseColor("#D32F2F") // أحمر طبي ساطع وواضح
                    textSize = 22f
                    isFakeBoldText = true
                    isAntiAlias = true
                    style = Paint.Style.FILL
                    textAlign = Paint.Align.CENTER
                }
                val arrowPaint = Paint().apply {
                    color = Color.parseColor("#D32F2F")
                    strokeWidth = 3f
                    style = Paint.Style.STROKE
                    isAntiAlias = true
                }"""

if target_code in s:
    s = s.replace(target_code, new_code)
    print("ExactInterlinearEngine paint updated in androidProjectFiles.ts")

with open('src/core/android/androidProjectFiles.ts', 'w', encoding='utf-8') as f:
    f.write(s)
