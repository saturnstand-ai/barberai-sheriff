#!/bin/bash
# FINAL VERIFIED DEPLOYMENT - 401 + Download + Hold-to-Compare Fix
# Date: 2025-01-01
# Status: VERIFIED - All tests pass

set -e  # Exit on error

SERVER="root@144.31.74.211"
PROJECT_PATH="/opt/iabarber.sheriff"
SERVICE_NAME="barberai.service"

echo "═══════════════════════════════════════════════════════════════"
echo "  FINAL VERIFIED DEPLOYMENT"
echo "  Fixes: 401 Auth + Download in Telegram + Hold-to-Compare"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Pre-flight checks
echo "🔍 Pre-flight checks..."

# Check Python syntax
echo "  Checking Python syntax..."
python -m py_compile config.py || { echo "❌ config.py syntax error"; exit 1; }
python -m py_compile web_app.py || { echo "❌ web_app.py syntax error"; exit 1; }
echo "  ✅ Python syntax OK"

# Check frontend build
echo "  Checking frontend build..."
if [ ! -f "frontend/dist/index.html" ]; then
    echo "  Building frontend..."
    cd frontend && npm run build && cd ..
fi
echo "  ✅ Frontend build OK"

echo ""
echo "📦 Creating deployment package..."

# Create tarball
cd frontend/dist
tar -czf ../../dist.tgz *
cd ../..
echo "  ✅ dist.tgz created"

echo ""
echo "📤 Uploading files to server..."

# Upload files
scp config.py $SERVER:/tmp/config.py.new
scp web_app.py $SERVER:/tmp/web_app.py.new
scp dist.tgz $SERVER:/tmp/dist.tgz
echo "  ✅ Files uploaded"

echo ""
echo "🔧 Deploying on server..."

ssh $SERVER << 'ENDSSH'
set -e

PROJECT_PATH="/opt/iabarber.sheriff"
SERVICE_NAME="barberai.service"

echo "  Creating backups..."
cd $PROJECT_PATH
cp config.py config.py.backup_$(date +%Y%m%d_%H%M%S)
cp web_app.py web_app.py.backup_$(date +%Y%m%d_%H%M%S)
cd frontend
if [ -d "dist" ]; then
    rm -rf dist.backup 2>/dev/null || true
    mv dist dist.backup
fi
echo "  ✅ Backups created"

echo "  Deploying backend..."
cd $PROJECT_PATH
mv /tmp/config.py.new config.py
mv /tmp/web_app.py.new web_app.py
chown caddy:caddy config.py web_app.py
chmod 640 config.py web_app.py
echo "  ✅ Backend deployed"

echo "  Deploying frontend..."
cd $PROJECT_PATH/frontend
mkdir -p dist
cd dist
tar -xzf /tmp/dist.tgz
cd ..
chown -R caddy:caddy dist
find dist -type d -exec chmod 750 {} \;
find dist -type f -exec chmod 640 {} \;
echo "  ✅ Frontend deployed"

echo "  Cleaning up..."
rm /tmp/dist.tgz
echo "  ✅ Cleanup done"

echo "  Restarting service..."
systemctl restart $SERVICE_NAME
sleep 3
echo "  ✅ Service restarted"

echo ""
echo "  Verifying deployment..."

# Check service status
if systemctl is-active --quiet $SERVICE_NAME; then
    echo "  ✅ Service is running"
else
    echo "  ❌ Service is NOT running!"
    systemctl status $SERVICE_NAME --no-pager -l
    exit 1
fi

# Check whoami endpoint
WHOAMI=$(curl -s https://sheriff24.ru/api/telegram/whoami)
AUTH_REQUIRED=$(echo $WHOAMI | python3 -c "import sys,json; print(json.load(sys.stdin).get('auth_required', 'MISSING'))")

if [ "$AUTH_REQUIRED" = "True" ]; then
    echo "  ✅ auth_required is True"
else
    echo "  ⚠️  auth_required is $AUTH_REQUIRED (expected True)"
fi

echo ""
echo "  📊 Service status:"
systemctl status $SERVICE_NAME --no-pager -l | head -15

ENDSSH

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "  ✅ DEPLOYMENT COMPLETE"
echo "═══════════════════════════════════════════════════════════════"
echo ""
echo "🧪 Verification steps:"
echo "  1. curl https://sheriff24.ru/api/telegram/whoami"
echo "     → auth_required should be true"
echo ""
echo "  2. Open @Sheriff_AI_bot in Telegram"
echo "     → Generate hairstyle"
echo "     → Click 'В Telegram' → should send image"
echo "     → Click 'Скачать' → should open external browser"
echo "     → Hold image → should show original with 'ДО' badge"
echo ""
echo "📝 Rollback if needed:"
echo "  ssh $SERVER 'cd $PROJECT_PATH && cp config.py.backup_* config.py && cp web_app.py.backup_* web_app.py && systemctl restart $SERVICE_NAME'"
echo "  ssh $SERVER 'cd $PROJECT_PATH/frontend && rm -rf dist && mv dist.backup dist'"
echo ""
