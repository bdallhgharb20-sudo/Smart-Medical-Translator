#!/usr/bin/env bash
# Script to generate release.keystore for Smart Medical Translator Android project

KEYSTORE_PATH="android/app/release.keystore"

if [ -f "$KEYSTORE_PATH" ]; then
    echo "[INFO] release.keystore already exists at $KEYSTORE_PATH"
    exit 0
fi

echo "[INFO] Generating release.keystore using keytool..."

if ! command -v keytool &> /dev/null; then
    echo "[ERROR] keytool could not be found. Please ensure Java JDK is installed."
    exit 1
fi

keytool -genkey -v \
    -keystore "$KEYSTORE_PATH" \
    -alias smartmedicalkey \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass android123 \
    -keypass android123 \
    -dname "CN=Smart Medical Translator, OU=Mobile, O=Medical, L=City, C=US"

if [ -f "$KEYSTORE_PATH" ]; then
    echo "[SUCCESS] release.keystore generated successfully at $KEYSTORE_PATH"
else
    echo "[ERROR] Failed to generate release.keystore"
    exit 1
fi
