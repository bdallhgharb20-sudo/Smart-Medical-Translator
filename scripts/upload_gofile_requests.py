import urllib.request
import json
import os

def upload_gofile():
    try:
        # Check current servers
        req = urllib.request.Request("https://api.gofile.io/servers", headers={"User-Agent": "curl/7.88.1"})
        with urllib.request.urlopen(req, timeout=10) as r:
            data = json.loads(r.read().decode('utf-8'))
        servers = data.get("data", {}).get("servers", [])
        server = servers[0]["name"]
        print(f"Targeting server: {server}")
        # Run curl with progress write to a log
        cmd = f'curl -s -S -X POST "https://{server}.gofile.io/contents/uploadfile" -F "file=@public/SmartMedicalTranslator.apk"'
        print(f"Executing: {cmd}")
        stream = os.popen(cmd)
        output = stream.read()
        print("Upload result output:", output)
        res = json.loads(output)
        if res.get("status") == "ok":
            link = res.get("data", {}).get("downloadPage")
            print("Gofile Link:", link)
            with open("public/gofile_download_link.txt", "w") as f:
                f.write(link + "\n")
            with open("dist/gofile_download_link.txt", "w") as f:
                f.write(link + "\n")
    except Exception as e:
        print("Error during upload:", e)

if __name__ == "__main__":
    upload_gofile()
