import urllib.request
import json
import os

def upload_fast():
    # Get fastest server
    req = urllib.request.Request("https://api.gofile.io/servers", headers={"User-Agent": "curl/7.68.0"})
    with urllib.request.urlopen(req, timeout=10) as r:
        data = json.loads(r.read().decode('utf-8'))
    servers = data.get("data", {}).get("servers", [])
    print(f"Available servers: {[s['name'] for s in servers[:3]]}")
    server = servers[0]["name"]
    url = f"https://{server}.gofile.io/contents/uploadfile"
    print(f"Uploading SmartMedicalTranslator.apk to {url}...")
    
    # Run curl with progress meter into output file
    cmd = f'curl --connect-timeout 20 --max-time 300 -X POST "{url}" -F "file=@public/SmartMedicalTranslator.apk" -o /tmp/gofile_result.json'
    ret = os.system(cmd)
    print(f"Curl return code: {ret}")
    if os.path.exists('/tmp/gofile_result.json'):
        with open('/tmp/gofile_result.json') as f:
            print("Response:", f.read())

if __name__ == "__main__":
    upload_fast()
