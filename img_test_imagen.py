# img_test_imagen_rest.py
import os, base64, requests
from dotenv import load_dotenv
load_dotenv(override=True)

KEY = os.environ["GOOGLE_API_KEY"]
url = f"https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-fast-generate-001:generate?key={KEY}"
body = {
  "prompt": {"text": "Photorealistic male portrait, side-part haircut, studio soft light, 4k"},
  "numberOfImages": 1,
  "imageDimensions": "1024x1024"
}
r = requests.post(url, json=body, timeout=120)
r.raise_for_status()
data = r.json()

# у разных ревизий разные поля, пробуем оба
img_b64 = (
    (data.get("images") or [{}])[0].get("bytesBase64Encoded")
    or (data.get("generatedImages") or [{}])[0].get("bytesBase64Encoded")
)
open("test_image.png","wb").write(base64.b64decode(img_b64))
print("Saved: test_image.png")
