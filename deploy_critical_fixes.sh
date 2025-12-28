#!/bin/bash
# Deploy Critical Fixes - Hold-to-Compare, Download Toast, Debug Endpoint
# Date: 2025-01-01

set -e  # Exit on error

SERVER="root@144.31.74.211"
PROJECT_PATH="/opt/iabarber.sheriff"
SERVICE_NAME="barberai.service"

echo "🚀 Deploying Critical Fixes..."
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
cd frontend
if [ -d "dist" ]; then
  rm -rf dist.backup
  mv dist dist.backup
fi
echo "✅ Backup created"

echo "🔄 Deploying backend..."
cd $PROJECT_PATH
mv /tmp/web_app.py.new web_app.py
chown root:www-data web_app.py
chmod 640 web_app.py
echo "✅ Backend deployed"

echo "🔄 Deploying frontend..."
cd $PROJECT_PATH/frontend
mkdir -p dist
cd dist
tar -xzf /tmp/dist.tgz
cd ..
chown -R root:www-data dist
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
systemctl status $SERVICE_NAME --no-pager -l

ENDSSH

echo ""
echo "✅ Deployment complete!"
echo ""
echo "🧪 Next steps:"
echo "1. Increment APP_VERSION in config.py (e.g., '20250101_2')"
echo "2. Restart service: ssh $SERVER 'systemctl restart $SERVICE_NAME'"
echo "3. Test whoami endpoint: curl https://sheriff24.ru/api/telegram/whoami"
echo "4. Test in Telegram: hold-to-compare, download, send-to-telegram"
echo ""
echo "📝 Rollback if needed:"
echo "   ssh $SERVER 'cd $PROJECT_PATH && cp web_app.py.backup_* web_app.py && systemctl restart $SERVICE_NAME'"
echo "   ssh $SERVER 'cd $PROJECT_PATH/frontend && rm -rf dist && mv dist.backup dist'"
echo ""
