import os
from dotenv import load_dotenv
from google import genai

load_dotenv()
c = genai.Client(api_key=os.getenv("GOOGLE_API_KEY"))

r = c.models.generate_content(
    model="gemini-2.0-flash",
    contents=["ping"]
)
print("OK, text reply:", r.candidates[0].content.parts[0].text[:80])
