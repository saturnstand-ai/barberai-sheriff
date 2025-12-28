#!/bin/bash
# Deploy Auth & Download Fix - 401 Error + Telegram WebView Download
# Date: 2025-01-01

set -e  # Exit on error

SERVER="root@144.31.74.211"
PROJECT_PATH="/opt/iabarber.sheriff"
SERVICE_NAME="barberai.service"

echo "🚀 Deploying Auth & Download Fixes..."
echo ""

# Step 1: Build frontend
echo "📦 Building frontend..."
cd frontend
npm run build
echo "✅ Frontend built"
echo ""

# Step 2: Create tarball
echo "📦 Creating tarball..."
cd dist
tar -czf dist.tgz *
cd ../..
echo "✅ Tarball created: frontend/dist/dist.tgz"
echo ""

# Step 3: Upload files
echo "📤 Uploading files to server..."
scp web_app.py $SERVER:/tmp/web_app.py.new
scp config.py $SERVER:/tmp/config.py.new
scp frontend/dist/dist.tgz $SERVER:/tmp/dist.tgz
echo "✅ Files uploaded"
echo ""

# Step 4: Deploy on server
echo "🔧 Deploying on server..."
ssh $SERVER << 'ENDSSH'
set -e

PROJECT_PATH="/opt/iabarber.sheriff"
SERVICE_NAME="barberai.service"

echo "📁 Backing up current version..."
cd $PROJECT_PATH
cp web_app.py web_app.py.backup_$(date +%Y%m%d_%H%M%S)
cp config.py config.py.backup_$(date +%Y%m%d_%H%M%S)
cd frontend
if [ -d "dist" ]; then
  rm -rf dist.backup
  mv dist dist.backup
fi
echo "✅ Backup created"

echo "🔄 Deploying backend..."
cd $PROJECT_PATH
mv /tmp/web_app.py.new web_app.py
mv /tmp/config.py.new config.py
chown caddy:caddy web_app.py config.py
chmod 640 web_app.py config.py
echo "✅ Backend deployed"

echo "🔄 Deploying frontend..."
cd $PROJECT_PATH/frontend
mkdir -p dist
cd dist
tar -xzf /tmp/dist.tgz
cd ..
chown -R caddy:caddy dist
find dist -type d -exec chmod 750 {} \;
find dist -type f -exec chmod 640 {} \;
chmod g+s dist
echo "✅ Frontend deployed"

echo "🧹 Cleaning up..."
rm /tmp/dist.tgz
echo "✅ Cleanup done"

echo "🔄 Restarting service..."
systemctl restart $SERVICE_NAME
sleep 2
echo "✅ Service restarted"

echo "📊 Service status:"
systemctl status $SERVICE_NAME --no-pager -l | head -20

ENDSSH

echo ""
echo "✅ Deployment complete!"
echo ""
echo "🧪 Verification steps:"
echo "1. Test whoami: curl https://sheriff24.ru/api/telegram/whoami"
echo "2. Check logs: ssh $SERVER 'journalctl -u $SERVICE_NAME -f --lines=50'"
echo "3. Test in Telegram:"
echo "   - Generate hairstyle"
echo "   - Click 'Скачать' → should download or open external browser"
echo "   - Click 'В Telegram' → check logs for initData presence"
echo "   - Hold image → should show original (with touch-action: none)"
echo ""
echo "📝 Rollback if needed:"
echo "   ssh $SERVER 'cd $PROJECT_PATH && cp web_app.py.backup_* web_app.py && cp config.py.backup_* config.py && systemctl restart $SERVICE_NAME'"
echo "   ssh $SERVER 'cd $PROJECT_PATH/frontend && rm -rf dist && mv dist.backup dist'"
echo ""
