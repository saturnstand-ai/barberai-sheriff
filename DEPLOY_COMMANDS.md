# Deployment Commands for Variants Feature

## Local Build & Package

```powershell
# 1. Build frontend
cd c:\Users\MSI\Desktop\ai-barber-bot-sherif\frontend
npm run build

# 2. Create tarball of dist folder
cd dist
tar -czf ..\dist.tgz *
cd ..
```

## Upload to Server

```powershell
# 3. Upload frontend dist.tgz
scp dist.tgz user@your-server:/tmp/dist.tgz

# 4. Upload updated backend files
scp ..\web_app.py user@your-server:/tmp/web_app.py
scp ..\services\ai_images.py user@your-server:/tmp/ai_images.py
scp ..\data\styles.json user@your-server:/tmp/styles.json
```

## Server Deployment

```bash
# 5. SSH into server
ssh user@your-server

# 6. Backup existing files
sudo cp /opt/iabarber.sheriff/web_app.py /opt/iabarber.sheriff/web_app.py.bak_$(date +%Y%m%d_%H%M%S)
sudo cp /opt/iabarber.sheriff/services/ai_images.py /opt/iabarber.sheriff/services/ai_images.py.bak_$(date +%Y%m%d_%H%M%S)
sudo cp /opt/iabarber.sheriff/data/styles.json /opt/iabarber.sheriff/data/styles.json.bak_$(date +%Y%m%d_%H%M%S)
sudo cp -r /opt/iabarber.sheriff/frontend/dist /opt/iabarber.sheriff/frontend/dist.bak_$(date +%Y%m%d_%H%M%S)

# 7. Deploy backend files
sudo cp /tmp/web_app.py /opt/iabarber.sheriff/web_app.py
sudo cp /tmp/ai_images.py /opt/iabarber.sheriff/services/ai_images.py
sudo cp /tmp/styles.json /opt/iabarber.sheriff/data/styles.json

# 8. Deploy frontend
sudo rm -rf /opt/iabarber.sheriff/frontend/dist/*
sudo tar -xzf /tmp/dist.tgz -C /opt/iabarber.sheriff/frontend/dist/

# 9. Fix ownership
sudo chown -R caddy:caddy /opt/iabarber.sheriff/frontend/dist
sudo chown caddy:caddy /opt/iabarber.sheriff/web_app.py
sudo chown caddy:caddy /opt/iabarber.sheriff/services/ai_images.py
sudo chown caddy:caddy /opt/iabarber.sheriff/data/styles.json

# 10. Restart service
sudo systemctl restart iabarber.service

# 11. Check service status
sudo systemctl status iabarber.service
```

## Verification Commands

```bash
# 12. Verify API returns variants
curl http://localhost:8000/api/styles | jq '.styles[] | select(.id=="messy_style") | .variants'

# Expected output: ["Короткие волосы", "Средние волосы", "Длинные волосы"]

# 13. Check service logs for variant application
sudo journalctl -u iabarber.service -f --since "5 minutes ago" | grep "Variant applied"

# Expected: Lines like "Variant applied: style_id=messy_style, variant='Длинные волосы' -> 'long hair length'"

# 14. Verify frontend assets (promos)
ls -lh /opt/iabarber.sheriff/frontend/dist/assets/promo_*

# Expected: promo_first_haircut-*.jpg, promo_student-*.jpg, promo_father_son-*.jpg

# 15. Test web interface
curl -I http://localhost:8000/
# Expected: HTTP/1.1 200 OK
```

## Acceptance Checks

### Backend API Check
```bash
# Verify /api/styles returns variants field
curl http://localhost:8000/api/styles | jq '.styles[] | {id, title, variants}'
```

**Expected**: All styles with variants should show them (e.g., messy_style, curtains, fade, etc.)

### UI Behavior Check
1. Open web app in browser
2. Select "Небрежный стиль" (messy_style)
3. **Verify**: Variant chips appear immediately (before photo upload)
4. **Verify**: Chips show "Короткие волосы", "Средние волосы", "Длинные волосы"
5. Select "Длинные волосы" chip
6. **Verify**: Display shows "Выбрано: Небрежный стиль — Длинные волосы"
7. Upload photo and generate
8. **Verify**: Result has long hair (not short)

### AI Generation Check
```bash
# Check logs during generation
sudo journalctl -u iabarber.service -f

# Look for lines like:
# "Variant applied: style_id=messy_style, variant='Длинные волосы' -> 'long hair length (12-20cm on top, flowing)'"
# "CRITICAL constraint: long hair length (12-20cm on top, flowing)"
# "FORBIDDEN: NOT short hair, NOT buzzcut, NOT cropped"
```

### Wish Field Check
1. In UI, enter text in "Пожелания" textarea
2. **Verify**: Character counter shows X/300
3. **Verify**: Cannot exceed 300 characters
4. Generate with wish text
5. **Verify**: Logs show wish text passed to AI

## Rollback (if needed)

```bash
# Restore from backup
sudo systemctl stop iabarber.service
sudo cp /opt/iabarber.sheriff/web_app.py.bak_YYYYMMDD_HHMMSS /opt/iabarber.sheriff/web_app.py
sudo cp /opt/iabarber.sheriff/services/ai_images.py.bak_YYYYMMDD_HHMMSS /opt/iabarber.sheriff/services/ai_images.py
sudo cp /opt/iabarber.sheriff/data/styles.json.bak_YYYYMMDD_HHMMSS /opt/iabarber.sheriff/data/styles.json
sudo rm -rf /opt/iabarber.sheriff/frontend/dist
sudo mv /opt/iabarber.sheriff/frontend/dist.bak_YYYYMMDD_HHMMSS /opt/iabarber.sheriff/frontend/dist
sudo systemctl start iabarber.service
```

## Notes

- **Backend changes**: Added `variant` and `wish` parameters to `/api/hairstyle/try` and `/api/hairstyle/try-dual` endpoints
- **Frontend changes**: Variant chips display immediately on style selection, wish textarea with 300-char limit
- **AI changes**: Variant constraints applied as CRITICAL with RU→EN translation and forbidden opposites
- **Promotions**: Auto-import from `assets/promos/` already implemented, images included in build
