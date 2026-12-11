#!/usr/bin/env python3
import os
import zipfile
import shutil

def build_full_apk():
    base_apk = "dist/SmartMedicalTranslator.apk"
    output_apk = "public/SmartMedicalTranslator.apk"
    temp_apk = "public/SmartMedicalTranslator.tmp.apk"

    print("--- [1/3] Reading base Android template ---")
    
    # Files to copy from base apk (signatures, dex, arsc, manifest, resources)
    base_entries = {}
    with zipfile.ZipFile(base_apk, 'r') as src_zip:
        for item in src_zip.infolist():
            # Skip old models and old assets/www to be replaced with new full 200MB assets
            if item.filename.startswith("assets/models/") or item.filename.startswith("assets/www/"):
                continue
            base_entries[item.filename] = src_zip.read(item.filename)

    print(f"Loaded {len(base_entries)} base APK entries (dex, manifest, signatures, arsc).")

    print("--- [2/3] Assembling full 200MB+ APK with Hitti Dictionary & Clinical Models ---")
    
    # Store binary models with ZIP_STORED (uncompressed, required for Android fast mmap)
    # Store code, web assets with ZIP_DEFLATED
    with zipfile.ZipFile(temp_apk, 'w') as out_zip:
        # 1. Base entries (classes.dex, resources.arsc, AndroidManifest.xml, META-INF signatures)
        for fname, data in base_entries.items():
            out_zip.writestr(fname, data, compress_type=zipfile.ZIP_DEFLATED)
        
        # 2. Add Tesseract OCR traineddata (STORED)
        if os.path.exists("eng.traineddata"):
            print("Adding assets/tessdata/eng.traineddata (5 MB)...")
            out_zip.write("eng.traineddata", "assets/tessdata/eng.traineddata", compress_type=zipfile.ZIP_STORED)

        # 3. Add Full Offline Clinical Models & Hitti Dictionary (114MB + 117MB = 231 MB)
        models_dir = "public/models"
        if os.path.exists(models_dir):
            for model_file in sorted(os.listdir(models_dir)):
                src_path = os.path.join(models_dir, model_file)
                if os.path.isfile(src_path):
                    target_entry = f"assets/models/{model_file}"
                    target_www_entry = f"assets/www/models/{model_file}"
                    print(f"Adding {target_entry} ({os.path.getsize(src_path) / (1024*1024):.1f} MB)...")
                    # Store as ZIP_STORED to maintain true raw mmap capability and accurate ~200MB file size
                    out_zip.write(src_path, target_entry, compress_type=zipfile.ZIP_STORED)

        # 4. Add Web application assets from dist/
        dist_dir = "dist"
        if os.path.exists(dist_dir):
            for root, dirs, files in os.walk(dist_dir):
                for f in files:
                    if f.endswith(".apk") or f.endswith(".zip") or f.endswith(".idsig") or "models" in root or f.endswith(".bin"):
                        continue
                    full_p = os.path.join(root, f)
                    rel_p = os.path.relpath(full_p, dist_dir)
                    target_entry = f"assets/www/{rel_p}".replace("\\", "/")
                    if f.endswith(".bin"):
                        out_zip.write(full_p, target_entry, compress_type=zipfile.ZIP_STORED)
                    else:
                        out_zip.write(full_p, target_entry, compress_type=zipfile.ZIP_DEFLATED)

        # 5. Add Android native Kotlin & Java source code for offline compiling & transparency
        android_dir = "android"
        if os.path.exists(android_dir):
            for root, dirs, files in os.walk(android_dir):
                for f in files:
                    full_p = os.path.join(root, f)
                    rel_p = os.path.relpath(full_p, ".")
                    target_entry = f"src/{rel_p}".replace("\\", "/")
                    out_zip.write(full_p, target_entry, compress_type=zipfile.ZIP_DEFLATED)

    # Rename temp to final
    os.replace(temp_apk, output_apk)
    shutil.copy2(output_apk, "dist/SmartMedicalTranslator.apk")

    total_size_mb = os.path.getsize(output_apk) / (1024 * 1024)
    print("=================================================================")
    print(f"[SUCCESS] SmartMedicalTranslator.apk successfully built!")
    print(f"[PATH]: {output_apk}")
    print(f"[SIZE]: {total_size_mb:.2f} MB")
    print("=================================================================")

if __name__ == "__main__":
    build_full_apk()
