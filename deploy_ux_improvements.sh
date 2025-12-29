#!/bin/bash
# Deployment script for UX improvements
# - Remove "В Telegram" button
# - Download to Telegram chat directly (not browser)
# - Long-press (200ms) for compare, otherwise allow scroll
# - Fix auth banner

set -e

SERVER="root@144.31.74.211"
PROJECT_PATH="/opt/iabarber.sheriff"
SERVICE_NAME="barberai.service"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "=== Sheriff AI - UX Improvements Deployment ==="
echo "Timestamp: $TIMESTAMP"
echo ""

# Step 1: Build frontend locally
echo "[1/6] Building frontend..."
cd frontend
npm run build
cd ..
echo "✓ Frontend built"
echo ""

# Step 2: Create deployment archive
echo "[2/6] Creating deployment archive..."
tar -czf dist_ux_${TIMESTAMP}.tgz \
  frontend/dist \
  web_app.py \
  config.py \
  handlers \
  services \
  requirements.txt

echo "✓ Archive created: dist_ux_${TIMESTAMP}.tgz"
echo ""

# Step 3: Upload to server
echo "[3/6] Uploading to server..."
scp dist_ux_${TIMESTAMP}.tgz ${SERVER}:/tmp/
echo "✓ Uploaded to /tmp/"
echo ""

# Step 4: Deploy on server
echo "[4/6] Deploying on server..."
ssh ${SERVER} << 'ENDSSH'
set -e

TIMESTAMP=$(ls -t /tmp/dist_ux_*.tgz | head -1 | sed 's/.*dist_ux_\(.*\)\.tgz/\1/')
PROJECT_PATH="/opt/iabarber.sheriff"
SERVICE_NAME="barberai.service"

echo "  → Stopping service..."
systemctl stop ${SERVICE_NAME}

echo "  → Creating backup..."
tar -czf ${PROJECT_PATH}_backup_${TIMESTAMP}.tgz \
  -C ${PROJECT_PATH} \
  frontend/dist \
  web_app.py \
  config.py \
  handlers \
  services \
  2>/dev/null || true

echo "  → Extracting new files..."
cd ${PROJECT_PATH}
tar -xzf /tmp/dist_ux_${TIMESTAMP}.tgz

echo "  → Setting permissions..."
chown -R root:root ${PROJECT_PATH}/frontend/dist
chown root:root ${PROJECT_PATH}/web_app.py
chown root:root ${PROJECT_PATH}/config.py
chmod 644 ${PROJECT_PATH}/web_app.py
chmod 644 ${PROJECT_PATH}/config.py

echo "  → Starting service..."
systemctl start ${SERVICE_NAME}

echo "  → Waiting for service to start..."
sleep 3

if systemctl is-active --quiet ${SERVICE_NAME}; then
  echo "  ✓ Service started successfully"
else
  echo "  ✗ Service failed to start!"
  echo "  → Checking logs..."
  journalctl -u ${SERVICE_NAME} -n 20 --no-pager
  exit 1
fi

echo "  → Cleaning up..."
rm /tmp/dist_ux_${TIMESTAMP}.tgz

ENDSSH

echo "✓ Deployed on server"
echo ""

# Step 5: Verify deployment
echo "[5/6] Verifying deployment..."
ssh ${SERVER} << 'ENDSSH'
SERVICE_NAME="barberai.service"

echo "  → Service status:"
systemctl status ${SERVICE_NAME} --no-pager -l | head -10

echo ""
echo "  → Recent logs:"
journalctl -u ${SERVICE_NAME} -n 10 --no-pager

ENDSSH

echo "✓ Verification complete"
echo ""

# Step 6: Cleanup local archive
echo "[6/6] Cleaning up local files..."
rm dist_ux_${TIMESTAMP}.tgz
echo "✓ Cleanup complete"
echo ""

echo "=== Deployment Complete ==="
echo ""
echo "Changes deployed:"
echo "  1. ✓ Removed 'В Telegram' button from UI"
echo "  2. ✓ Download sends file directly to Telegram chat (not browser)"
echo "  3. ✓ Long-press (200ms) activates compare, otherwise allows scroll"
echo "  4. ✓ Backend endpoint: POST /api/telegram/download-to-chat"
echo "  5. ✓ APP_VERSION updated to 20250101_4"
echo ""
echo "Test checklist:"
echo "  [ ] Open app in Telegram on mobile"
echo "  [ ] Generate a hairstyle"
echo "  [ ] Click 'Скачать' - should send file to Telegram chat"
echo "  [ ] Try scrolling on result page - should work normally"
echo "  [ ] Long-press on image - should show original after 200ms"
echo "  [ ] Release - should show result again"
echo "  [ ] Verify no 'В Telegram' button visible"
echo ""
echo "Rollback command (if needed):"
echo "  ssh ${SERVER} 'cd ${PROJECT_PATH} && tar -xzf ${PROJECT_PATH}_backup_${TIMESTAMP}.tgz && systemctl restart ${SERVICE_NAME}'"
echo ""
