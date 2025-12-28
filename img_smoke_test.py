import os
from dotenv import load_dotenv
from google import genai
from google.genai import types

# грузим .env
load_dotenv(override=True)

api_key = os.getenv("GOOGLE_API_KEY")
model = os.getenv("IMAGES_MODEL", "gemini-2.5-flash-image")

if not api_key:
    raise RuntimeError("GOOGLE_API_KEY пуст")

print("KEY prefix:", api_key[:8])
print("MODEL:", model)

client = genai.Client(api_key=api_key)

prompt = "Photorealistic male portrait, side-part haircut, studio soft light, 4k"

# для Gemini 2.5 Flash Image используем generate_content
resp = client.models.generate_content(
    model=model,
    contents=[prompt],
    config=types.GenerateContentConfig(
        response_modalities=["IMAGE"],
    ),
)

saved = False
for part in resp.parts:
    if getattr(part, "inline_data", None):
        img = part.as_image()  # PIL.Image
        img.save("test_image.png")
        print("Saved: test_image.png")
        saved = True

if not saved:
    print("Ответ без картинки, части:", resp.parts)
