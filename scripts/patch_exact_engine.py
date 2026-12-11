with open('android/app/src/main/java/com/example/smartmedicaltranslator/ExactInterlinearEngine.kt', 'r', encoding='utf-8') as f:
    s = f.read()

target = """                // إعداد قلم رسم الترجمة العربية (اللون الأحمر المخصص للترجمة السطرية)
                val arabicPaint = Paint().apply {
                    color = Color.parseColor("#9C0006") // لون أحمر طبي واضح
                    textSize = 20f
                    isAntiAlias = true
                    style = Paint.Style.FILL
                    textAlign = Paint.Align.CENTER
                }"""

replacement = """                // إعداد قلم رسم الترجمة العربية باللون الأحمر الواضح والخط العريض
                val arabicPaint = Paint().apply {
                    color = Color.parseColor("#D32F2F") // أحمر واضح ساطع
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

if target in s:
    s = s.replace(target, replacement)
    print("ExactInterlinearEngine.kt updated successfully")

with open('android/app/src/main/java/com/example/smartmedicaltranslator/ExactInterlinearEngine.kt', 'w', encoding='utf-8') as f:
    f.write(s)
