import urllib.request
import urllib.parse
import json
import os
import sys

def upload_to_gofile(file_path):
    if not os.path.exists(file_path):
        print(f"File {file_path} does not exist!")
        return None
    
    file_size_mb = os.path.getsize(file_path) / (1024 * 1024)
    print(f"Starting upload for: {file_path} ({file_size_mb:.2f} MB)...")
    
    # Step 1: Get best server
    server_req = urllib.request.Request("https://api.gofile.io/servers", headers={"User-Agent": "SmartMedicalTranslator/1.0"})
    with urllib.request.urlopen(server_req, timeout=15) as resp:
        server_resp = json.loads(resp.read().decode('utf-8'))
    
    if server_resp.get("status") != "ok" or not server_resp.get("data", {}).get("servers"):
        print("Failed to retrieve gofile servers:", server_resp)
        return None
    
    server_name = server_resp["data"]["servers"][0]["name"]
    upload_url = f"https://{server_name}.gofile.io/contents/uploadfile"
    print(f"Target Gofile upload URL: {upload_url}")
    
    # Step 2: Multipart form upload using curl for robustness with large 260MB files
    curl_cmd = f'curl -# -X POST "{upload_url}" -F "file=@{file_path}" -o /tmp/gofile_upload_res.json'
    print(f"Executing upload with curl...")
    res_code = os.system(curl_cmd)
    
    if res_code != 0:
        print(f"Curl failed with code: {res_code}")
        return None
    
    with open('/tmp/gofile_upload_res.json', 'r') as f:
        resp_json = json.load(f)
    
    print("Gofile Upload Response:")
    print(json.dumps(resp_json, indent=2))
    
    if resp_json.get("status") == "ok":
        download_page = resp_json.get("data", {}).get("downloadPage")
        file_id = resp_json.get("data", {}).get("fileId")
        print("\n=======================================================")
        print(f"SUCCESS! Gofile Download URL: {download_page}")
        print(f"File ID: {file_id}")
        print("=======================================================\n")
        
        # Save download URL to a file for app reference
        with open('public/gofile_download_link.txt', 'w') as out_f:
            out_f.write(download_page + "\n")
            out_f.write(f"Size: {file_size_mb:.2f} MB\n")
            out_f.write(f"Direct link info: {json.dumps(resp_json.get('data', {}))}\n")
        return download_page
    else:
        print("Upload did not return ok status:", resp_json)
        return None

if __name__ == "__main__":
    apk_file = "public/SmartMedicalTranslator.apk"
    upload_to_gofile(apk_file)
