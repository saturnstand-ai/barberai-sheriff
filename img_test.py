import os
from dotenv import load_dotenv
from google import genai

load_dotenv(override=True)
client = genai.Client(api_key=os.getenv("GOOGLE_API_KEY"))
model  = os.getenv("IMAGES_MODEL","gemini-2.5-flash-image")

prompt = "A photorealistic male portrait, side-part haircut, sharp fade, studio soft light, 4k"
resp = client.models.generate_content(model=model, contents=[prompt])

saved = False
for part in resp.parts:
    if getattr(part, "inline_data", None):
        img = part.as_image()  # PIL.Image
        img.save("test_image.png")
        print("Saved: test_image.png")
        saved = True

if not saved:
    print("Ответ без картинки:", [getattr(p, "text", None) for p in resp.parts])
