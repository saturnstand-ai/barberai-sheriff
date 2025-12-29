#!/bin/bash
# Deployment script: Fix download navigation issue
# - Remove openLink/window.open from download flow
# - In Telegram: send file to chat via API (NO browser opening)
# - In browser: blob download (NO page navigation)

set -e

SERVER="root@144.31.74.211"
PROJECT_PATH="/opt/iabarber.sheriff"
SERVICE_NAME="barberai.service"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "=== Sheriff AI - Download Fix Deployment ==="
echo "Timestamp: $TIMESTAMP"
echo ""

# Step 1: Build frontend locally
echo "[1/7] Building frontend..."
cd frontend
npm run build
cd ..
echo "✓ Frontend built"
echo ""

# Step 2: Verify backend compiles
echo "[2/7] Verifying backend..."
python -m py_compile web_app.py
echo "✓ Backend verified"
echo ""

# Step 3: Create deployment archive
echo "[3/7] Creating deployment archive..."
tar -czf dist_download_fix_${TIMESTAMP}.tgz \
  frontend/dist \
  web_app.py \
  config.py

echo "✓ Archive created: dist_download_fix_${TIMESTAMP}.tgz"
echo ""

# Step 4: Upload to server
echo "[4/7] Uploading to server..."
scp dist_download_fix_${TIMESTAMP}.tgz ${SERVER}:/tmp/
echo "✓ Uploaded to /tmp/"
echo ""

# Step 5: Deploy on server
echo "[5/7] Deploying on server..."
ssh ${SERVER} << 'ENDSSH'
set -e

TIMESTAMP=$(ls -t /tmp/dist_download_fix_*.tgz | head -1 | sed 's/.*dist_download_fix_\(.*\)\.tgz/\1/')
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
  2>/dev/null || true

echo "  → Extracting new files..."
cd ${PROJECT_PATH}
tar -xzf /tmp/dist_download_fix_${TIMESTAMP}.tgz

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
rm /tmp/dist_download_fix_${TIMESTAMP}.tgz

ENDSSH

echo "✓ Deployed on server"
echo ""

# Step 6: Verify deployment
echo "[6/7] Verifying deployment..."
ssh ${SERVER} << 'ENDSSH'
SERVICE_NAME="barberai.service"

echo "  → Service status:"
systemctl status ${SERVICE_NAME} --no-pager -l | head -10

echo ""
echo "  → Testing API endpoints:"
echo "    - GET /api/styles"
curl -s -o /dev/null -w "      Status: %{http_code}\n" http://127.0.0.1:8000/api/styles

echo "    - GET /api/telegram/whoami"
curl -s -o /dev/null -w "      Status: %{http_code}\n" http://127.0.0.1:8000/api/telegram/whoami

echo ""
echo "  → Recent logs:"
journalctl -u ${SERVICE_NAME} -n 10 --no-pager

ENDSSH

echo "✓ Verification complete"
echo ""

# Step 7: Cleanup local archive
echo "[7/7] Cleaning up local files..."
rm dist_download_fix_${TIMESTAMP}.tgz
echo "✓ Cleanup complete"
echo ""

echo "=== Deployment Complete ==="
echo ""
echo "Changes deployed:"
echo "  1. ✓ Removed openLink() from download flow"
echo "  2. ✓ In Telegram: sends file to chat via API (NO browser)"
echo "  3. ✓ In browser: blob download (NO navigation)"
echo "  4. ✓ Error handling: returns 'error' instead of opening new tab"
echo ""
echo "Test checklist:"
echo "  [ ] Open app in Telegram on mobile"
echo "  [ ] Generate a hairstyle"
echo "  [ ] Click 'Скачать'"
echo "  [ ] Verify: NO browser opens, NO page navigation"
echo "  [ ] Verify: File appears in Telegram chat"
echo "  [ ] Test in regular browser: file downloads without navigation"
echo ""
echo "Rollback command (if needed):"
echo "  ssh ${SERVER} 'cd ${PROJECT_PATH} && tar -xzf ${PROJECT_PATH}_backup_${TIMESTAMP}.tgz && systemctl restart ${SERVICE_NAME}'"
echo ""
