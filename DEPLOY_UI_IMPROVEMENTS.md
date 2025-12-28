# Deployment Guide: Promotions Page UI Improvements

## Changes Summary

### Promotions Page Redesign
**File**: `frontend/src/pages/PromotionsPage.tsx`

**Key Improvements**:
1. **Full Image Visibility**: Changed from `object-cover` (crops) to `object-contain` (shows full image)
2. **Fixed Aspect Ratio**: All cards have uniform height with 16:10 aspect ratio
3. **Loading States**: Added spinner animation while images load
4. **Premium UI**: Gradient backgrounds, soft shadows, proper spacing
5. **CTA Button**: Added "Записаться" (Book Now) button to each card
6. **Conditions Text**: Added small text for promotion conditions
7. **Mobile-First**: Optimized for 360-430px width viewports

**Visual Changes**:
- Image container: Fixed aspect ratio (16:10), gradient background, centered images
- Images: Full visibility with `object-contain`, no cropping
- Title: Single line (text-xl), line-clamp-1
- Description: 1-2 lines (text-sm), line-clamp-2
- Price: Large (text-3xl), bold, sheriff-accent color
- Conditions: Small text (text-xs), muted color
- CTA: Full-width button, sheriff-accent background, hover effects

## Build Verification

```powershell
# Frontend build successful
cd frontend
npm run build
# ✓ built in 4.98s
# No TypeScript errors
# No lint errors
```

## Deployment Commands

### 1. Local Build (Windows PowerShell)

```powershell
# Navigate to frontend
cd frontend

# Build production bundle
npm run build

# Verify build output
ls dist
```

### 2. Upload to Server

```powershell
# Upload frontend dist to server
scp -r frontend/dist/* root@144.31.74.211:/opt/iabarber.sheriff/frontend/dist/

# Alternative: Upload as zip
Compress-Archive -Path frontend/dist/* -DestinationPath frontend-dist.zip
scp frontend-dist.zip root@144.31.74.211:/tmp/
```

### 3. Server Deployment (SSH to server)

```bash
# SSH to server
ssh root@144.31.74.211

# Navigate to project
cd /opt/iabarber.sheriff

# If uploaded as zip
cd /tmp
unzip -o frontend-dist.zip -d /opt/iabarber.sheriff/frontend/dist/
rm frontend-dist.zip

# Set permissions
chown -R www-data:www-data /opt/iabarber.sheriff/frontend/dist
chmod -R 755 /opt/iabarber.sheriff/frontend/dist

# Reload Caddy (if needed)
systemctl reload caddy

# Check Caddy status
systemctl status caddy
```

### 4. Cache Bust (Important!)

Update `APP_VERSION` in `config.py` to force Telegram cache refresh:

```python
# config.py
APP_VERSION = "20250101_2"  # Increment version
```

Then restart backend:

```bash
systemctl restart barberai.service
systemctl status barberai.service
```

## Verification

### 1. Check Frontend Files

```bash
# Verify dist files exist
ls -lh /opt/iabarber.sheriff/frontend/dist/
ls -lh /opt/iabarber.sheriff/frontend/dist/assets/

# Check promo images
ls -lh /opt/iabarber.sheriff/frontend/dist/assets/promo_*
```

### 2. Test in Browser

```bash
# Test main page
curl -I https://sheriff24.ru/

# Test assets
curl -I https://sheriff24.ru/assets/index-*.css
curl -I https://sheriff24.ru/assets/promo_first_haircut-*.jpg
```

### 3. Test in Telegram

1. Open Telegram bot
2. Send `/start`
3. Click "Открыть приложение" (should include `?v=20250101_2`)
4. Navigate to "Акции" tab
5. Verify:
   - Images load with spinner animation
   - Images show completely (no cropping)
   - All cards have uniform height
   - "Записаться" button appears on each card
   - Conditions text shows below price
   - Mobile layout looks good (360-430px width)

### 4. Check Logs

```bash
# Backend logs
journalctl -u barberai.service --no-pager -n 100

# Caddy logs
journalctl -u caddy --no-pager -n 50
```

## Rollback (if needed)

```bash
# Restore from backup
cd /opt/iabarber.sheriff
cp -r frontend/dist.backup/* frontend/dist/

# Reload Caddy
systemctl reload caddy
```

## Technical Details

### Image Loading Flow
1. Component mounts → shows loading spinner
2. Image starts loading (lazy)
3. `onLoad` fires → hide spinner, fade in image
4. `onError` fires → show fallback emoji (🎁)

### Aspect Ratio
- Container: `style={{ aspectRatio: '16/10' }}`
- Image: `object-contain` (full visibility)
- Background: Gradient from sheriff-bg-elevated to sheriff-bg

### Mobile Optimization
- Cards: Full width with proper spacing
- Text: Line clamping (title: 1 line, description: 2 lines)
- Button: Full width, touch-friendly (py-2.5)
- Spacing: Consistent margins and padding

## Files Changed

- `frontend/src/pages/PromotionsPage.tsx` (redesigned)

## Next Steps

1. Test on real devices (iOS/Android Telegram)
2. Verify images show completely without cropping
3. Check loading performance on slow connections
4. Consider adding booking functionality to CTA button
5. Monitor user engagement with new design

## Notes

- Images are loaded via Vite's `import.meta.glob` from `frontend/src/assets/promos/`
- Image keys: `promo_first_haircut`, `promo_student`, `promo_father_son`
- All cards use GlowCard component with gold glow effect
- Loading states prevent layout shift (CLS)
- Uniform card heights ensure consistent grid layout
