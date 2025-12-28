# FAQ Fix Summary

## Problem
Server returns 500 errors with TypeError:
```
TypeError: HairFaqAIService.answer() got an unexpected keyword argument 'user_id'
TypeError: HairFaqAIService.answer() got an unexpected keyword argument 'images'
```

## Root Cause
Server is running **old code** where `services/hair_faq_ai.py` doesn't have the updated `answer()` method signature.

## Solution Status
✅ **Local code is already correct** - no changes needed to `services/hair_faq_ai.py` or `web_app.py`
❌ **Server needs deployment** - must deploy updated files and restart service

---

## Files Status

### services/hair_faq_ai.py ✅ CORRECT
Current signature (lines 118-126):
```python
async def answer(
    self,
    question: str,
    *,
    face_shape: Optional[str] = None,
    hair_type: Optional[str] = None,
    user_id: Optional[str] = None,        # ✅ Present
    images: Optional[List[bytes]] = None,  # ✅ Present
) -> str:
```

### web_app.py ✅ CORRECT
Calls with correct parameters:
- Line 1323: `await hair_faq_ai_service.answer(..., user_id=user_id, images=image_bytes_list)`
- Line 1451: `await hair_faq_ai_service.answer(..., images=[image_bytes])`

---

## Deployment Commands

### Quick Deploy (Recommended)
```bash
# Make script executable
chmod +x deploy_fix.sh

# Deploy to server
./deploy_fix.sh ubuntu@YOUR_SERVER_IP
```

### Manual Deploy
```bash
# 1. Verify local files
python -m py_compile services/hair_faq_ai.py
python -m py_compile web_app.py

# 2. Deploy to server
scp services/hair_faq_ai.py ubuntu@SERVER:/opt/iabarber.sheriff/services/
scp web_app.py ubuntu@SERVER:/opt/iabarber.sheriff/

# 3. SSH to server and restart
ssh ubuntu@SERVER

cd /opt/iabarber.sheriff

# Clear Python cache (IMPORTANT!)
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete

# Restart service
sudo systemctl restart iabarber.service

# Check status
sudo systemctl status iabarber.service

# Follow logs
sudo journalctl -u iabarber.service -f
```

---

## Verification Commands

### On Server (after deployment)
```bash
# Check service is running
sudo systemctl status iabarber.service

# Check recent logs for errors
sudo journalctl -u iabarber.service -n 50 --no-pager | grep -i error

# Test FAQ endpoint
curl -X POST "http://localhost:8001/api/faq/ask" \
  -H "Content-Type: application/json" \
  -d '{"question": "Какая стрижка подойдёт для овального лица?"}' \
  -w "\nHTTP: %{http_code}\n"

# Expected: 200 OK with Russian answer

# Test FAQ with images (if you have a test image)
curl -X POST "http://localhost:8001/api/faq/ask-with-images" \
  -F "question=Анализируй фото" \
  -F "images=@/tmp/test.jpg" \
  -w "\nHTTP: %{http_code}\n"

# Expected: 200 OK or 422 (not 500!)

# Test face shape detection
curl -X POST "http://localhost:8001/api/vision/face-shape" \
  -F "photo=@/tmp/test.jpg" \
  -w "\nHTTP: %{http_code}\n"

# Expected: 200 OK or 422 (not 500!)
```

---

## What Changed (for reference)

### services/hair_faq_ai.py
**Added parameters to `answer()` method:**
- `user_id: Optional[str] = None` - for conversation memory
- `images: Optional[List[bytes]] = None` - for vision analysis

**Added new methods:**
- `_answer_with_vision()` - handles image analysis via Gemini Vision
- `_answer_text_only()` - handles text-only queries with memory

**Added ConversationMemory class:**
- Stores last 20 messages per user
- 24-hour TTL
- In-memory storage

### web_app.py
**Updated error handling in:**
- `/api/faq/ask-with-images` - validates images, returns 422/415/413 instead of 500
- `/api/vision/face-shape` - validates images, detects "no face" → 422

**Error classification:**
- 415: Invalid file format
- 413: File too large
- 422: Face not found / bad quality
- 502: AI service unavailable (quota, auth)
- 504: AI timeout
- 500: Only for unexpected errors

---

## Troubleshooting

### Service won't start
```bash
# Check detailed logs
sudo journalctl -u iabarber.service -n 100 --no-pager

# Check Python syntax
cd /opt/iabarber.sheriff
python -m py_compile services/hair_faq_ai.py
python -m py_compile web_app.py
```

### Still getting TypeError after deployment
```bash
# Python cache not cleared - do this:
cd /opt/iabarber.sheriff
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete

# Force stop and start
sudo systemctl stop iabarber.service
sleep 3
sudo systemctl start iabarber.service
```

### Getting 502 errors
- Check `GOOGLE_API_KEY` is set in `.env`
- Verify Gemini API quota: https://console.cloud.google.com/
- Check logs: `sudo journalctl -u iabarber.service -f`

---

## Expected Behavior After Fix

| Endpoint | Input | Expected Status | Expected Response |
|----------|-------|----------------|-------------------|
| `/api/faq/ask` | Valid question | 200 | Russian answer |
| `/api/faq/ask` | AI down | 502 | "AI сервис временно недоступен" |
| `/api/faq/ask-with-images` | Valid image + question | 200 | Analysis + answer |
| `/api/faq/ask-with-images` | No face in image | 422 | "Лицо не найдено..." |
| `/api/faq/ask-with-images` | Invalid format | 415 | "Неверный формат..." |
| `/api/faq/ask-with-images` | File > 5MB | 413 | "Фото слишком большое..." |
| `/api/vision/face-shape` | Valid selfie | 200 | JSON with face_shape |
| `/api/vision/face-shape` | No face | 422 | "Лицо не найдено..." |
| `/api/vision/face-shape` | AI quota exceeded | 502 | "AI сервис временно недоступен" |

---

## Files to Deploy

1. `services/hair_faq_ai.py` - Updated service with vision support
2. `web_app.py` - Updated endpoints with better error handling

**No other files need changes.**

---

## Post-Deployment Checklist

- [ ] Service started: `sudo systemctl status iabarber.service`
- [ ] No TypeError in logs: `sudo journalctl -u iabarber.service -n 20`
- [ ] `/api/faq/ask` returns 200
- [ ] `/api/faq/ask-with-images` returns 200 or 422 (not 500)
- [ ] `/api/vision/face-shape` returns 200 or 422 (not 500)
- [ ] Frontend FAQ page works
- [ ] Frontend can attach photos

---

## Contact

If issues persist after deployment:
1. Check logs: `sudo journalctl -u iabarber.service -f`
2. Verify Python cache cleared
3. Verify `.env` has `GOOGLE_API_KEY`
4. Check Gemini API quota
