#!/bin/bash
set -e

echo "=========================================="
echo "[INFO] Starting full application build and package..."
echo "=========================================="

# Navigate to android directory if gradlew is there and not in root
if [ -d "android" ] && [ ! -f "./gradlew" ]; then
    cd android
fi

# 1. إعطاء الصلاحيات وتنظيف مخلفات البناء القديمة التالفة
if [ -f "./gradlew" ]; then
    chmod +x gradlew
else
    echo "[ERROR] gradlew file not found!"
    exit 1
fi

./gradlew clean

# 2. جلب التبعيات وبناء التطبيق بالكامل (نسخة Debug و Release)
echo "[INFO] Compiling and assembling the full APK..."
./gradlew assembleDebug
./gradlew assembleRelease

# 3. تحديد مسار ملف الـ APK الناتج
APK_PATH="app/build/outputs/apk/debug/app-debug.apk"

if [ -f "$APK_PATH" ]; then
    FILE_SIZE=$(du -h "$APK_PATH" | cut -f1)
    echo "=========================================="
    echo "[SUCCESS] Application built successfully!"
    echo "[INFO] File Size: $FILE_SIZE (Must be several MBs)"
    echo "=========================================="
    
    echo "[INFO] Uploading the APK to Gofile..."
    
    # الحصول على خادم رفع متاح من Gofile
    SERVER=$(curl -s https://api.gofile.io/servers | grep -o '"server":"[^"]*' | head -1 | cut -d'"' -f4)
    
    if [ -n "$SERVER" ]; then
        # رفع ملف الـ APK السليم
        UPLOAD_RESPONSE=$(curl -s -F "file=@$APK_PATH" "https://$SERVER.gofile.io/contents/uploadfile")
        
        # استخراج وعرض رابط التحميل المباشر
        LINK=$(echo "$UPLOAD_RESPONSE" | grep -o '"downloadPage":"[^"]*' | cut -d'"' -f4)
        
        echo "=========================================="
        if [ -n "$LINK" ]; then
            echo "[SUCCESS] Upload complete!"
            echo "[DIRECT LINK]: https://gofile.io/d/$LINK"
            echo "$LINK"
        else
            echo "[WARNING] Upload finished, full response: $UPLOAD_RESPONSE"
        fi
        echo "=========================================="
    else
        echo "[ERROR] Failed to reach Gofile servers."
    fi
else
    echo "[ERROR] Build failed: The APK file was not generated."
    exit 1
fi
