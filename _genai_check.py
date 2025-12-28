# img_test_imagen.py
import os
from dotenv import load_dotenv
from google import genai

load_dotenv(override=True)
client = genai.Client(api_key=os.getenv("GOOGLE_API_KEY"))

resp = client.images.generate(
    model="imagen-4.0-fast-generate-001",   # смотри list_models — у тебя она есть
    prompt="Photorealistic male portrait, side-part haircut, studio soft light, 4k",
    number_of_images=1,                     # опционально
    size="1024x1024",                       # опционально
)

img = resp.generated_images[0].as_image()  # PIL.Image
img.save("test_image.png")
print("Saved: test_image.png")
