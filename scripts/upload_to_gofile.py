import urllib.request
import urllib.parse
import json
import os
import sys

def upload_file(file_path):
    print(f"Preparing to upload {file_path} (size: {os.path.getsize(file_path)/(1024*1024):.2f} MB)...")
    # 1. Get available server
    server_req = urllib.request.Request("https://api.gofile.io/servers", headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(server_req, timeout=10) as resp:
        server_data = json.loads(resp.read().decode('utf-8'))
    
    if server_data.get("status") != "ok" or not server_data.get("data", {}).get("servers"):
        raise Exception(f"Failed to get gofile server: {server_data}")
    
    server_name = server_data["data"]["servers"][0]["name"]
    upload_url = f"https://{server_name}.gofile.io/contents/uploadfile"
    print(f"Selected gofile server: {server_name} -> {upload_url}")
    return upload_url

if __name__ == "__main__":
    target = "public/SmartMedicalTranslator.apk"
    upload_file(target)
