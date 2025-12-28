# Deployment Guide: Fix HairFaqAIService TypeError

## Problem
Server returns 500 errors on `/api/faq/*` endpoints with:
- `TypeError: HairFaqAIService.answer() got an unexpected keyword argument 'user_id'`
- `TypeError: HairFaqAIService.answer() got an unexpected keyword argument 'images'`

## Root Cause
The server is running old code where `HairFaqAIService.answer()` doesn't accept `user_id` and `images` parameters.

## Solution
Deploy the updated `services/hair_faq_ai.py` to the server.

---

## Deployment Steps

### 1. Verify Local Files Compile
```bash
# On local machine
python -m py_compile services/hair_faq_ai.py
python -m py_compile web_app.py

# Should return no errors
```

### 2. Deploy Files to Server
```bash
# Replace USER and SERVER with actual values
SERVER_USER="your_user"
SERVER_HOST="your_server_ip"
SERVER_PATH="/opt/iabarber.sheriff"

# Deploy updated service file
scp services/hair_faq_ai.py ${SERVER_USER}@${SERVER_HOST}:${SERVER_PATH}/services/

# Deploy updated web_app.py (if modified)
scp web_app.py ${SERVER_USER}@${SERVER_HOST}:${SERVER_PATH}/
```

### 3. SSH to Server and Restart Service
```bash
# SSH to server
ssh ${SERVER_USER}@${SERVER_HOST}

# Navigate to project directory
cd /opt/iabarber.sheriff

# Clear Python cache (important!)
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete

# Verify files are updated
ls -lh services/hair_faq_ai.py web_app.py

# Restart the service
sudo systemctl restart iabarber.service

# Check service status
sudo systemctl status iabarber.service

# Follow logs to verify no errors
sudo journalctl -u iabarber.service -f
```

### 4. Verify Endpoints Work
```bash
# Test FAQ endpoint (text only)
curl -X POST "http://localhost:8001/api/faq/ask" \
  -H "Content-Type: application/json" \
  -d '{"question": "Какая стрижка подойдёт для овального лица?"}' \
  -w "\nHTTP Status: %{http_code}\n"

# Expected: 200 OK with Russian answer

# Test FAQ with images endpoint
curl -X POST "http://localhost:8001/api/faq/ask-with-images" \
  -F "question=Какая у меня форма лица?" \
  -F "images=@/tmp/test_selfie.jpg" \
  -w "\nHTTP Status: %{http_code}\n"

# Expected: 200 OK with analysis (or 422 if no face detected)

# Test face shape detection
curl -X POST "http://localhost:8001/api/vision/face-shape" \
  -F "photo=@/tmp/test_selfie.jpg" \
  -w "\nHTTP Status: %{http_code}\n"

# Expected: 200 OK with face_shape JSON
```

---

## Key Changes in services/hair_faq_ai.py

The `answer()` method now accepts:
```python
async def answer(
    self,
    question: str,
    *,
    face_shape: Optional[str] = None,
    hair_type: Optional[str] = None,
    user_id: Optional[str] = None,        # NEW
    images: Optional[List[bytes]] = None,  # NEW
) -> str:
```

### New Features:
1. **user_id**: Enables conversation memory (stores last 20 messages per user, 24h TTL)
2. **images**: Enables vision analysis via Gemini Vision API
3. **Graceful fallback**: If images provided but vision not available, falls back to text-only mode

---

## Troubleshooting

### If service fails to start:
```bash
# Check logs for detailed error
sudo journalctl -u iabarber.service -n 50 --no-pager

# Check Python syntax
cd /opt/iabarber.sheriff
python -m py_compile services/hair_faq_ai.py
python -m py_compile web_app.py
```

### If still getting TypeError:
```bash
# Ensure Python cache is cleared
cd /opt/iabarber.sheriff
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete

# Force reload
sudo systemctl stop iabarber.service
sleep 2
sudo systemctl start iabarber.service
```

### If getting 502 errors:
- Check that `GOOGLE_API_KEY` is set in `.env`
- Verify Gemini API quota is not exceeded
- Check logs: `sudo journalctl -u iabarber.service -f`

---

## Expected HTTP Status Codes

| Endpoint | Scenario | Status | Detail |
|----------|----------|--------|--------|
| `/api/faq/ask` | Success | 200 | Russian answer |
| `/api/faq/ask` | AI service down | 502 | "AI сервис временно недоступен" |
| `/api/faq/ask-with-images` | Success | 200 | Analysis with answer |
| `/api/faq/ask-with-images` | No face in photo | 422 | "Лицо не найдено..." |
| `/api/faq/ask-with-images` | Invalid file format | 415 | "Неверный формат..." |
| `/api/faq/ask-with-images` | File too large | 413 | "Фото слишком большое..." |
| `/api/vision/face-shape` | Success | 200 | JSON with face_shape |
| `/api/vision/face-shape` | No face detected | 422 | "Лицо не найдено..." |
| `/api/vision/face-shape` | AI quota exceeded | 502 | "AI сервис временно недоступен" |

---

## Rollback Plan

If deployment causes issues:
```bash
# On server
cd /opt/iabarber.sheriff

# Restore from deploy backup (if exists)
cp deploy/services/hair_faq_ai.py services/
cp deploy/web_app.py .

# Clear cache and restart
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
sudo systemctl restart iabarber.service
```

---

## Post-Deployment Checklist

- [ ] Service started successfully: `sudo systemctl status iabarber.service`
- [ ] No errors in logs: `sudo journalctl -u iabarber.service -n 20`
- [ ] `/api/faq/ask` returns 200
- [ ] `/api/faq/ask-with-images` returns 200 or 422 (not 500)
- [ ] `/api/vision/face-shape` returns 200 or 422 (not 500)
- [ ] Frontend FAQ page works (can send messages)
- [ ] Frontend FAQ page can attach photos
