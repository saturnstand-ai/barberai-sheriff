#!/bin/bash
# Quick deployment script for FAQ fix
# Usage: ./deploy_fix.sh user@server

set -e

if [ -z "$1" ]; then
    echo "Usage: $0 user@server"
    echo "Example: ./deploy_fix.sh ubuntu@192.168.1.100"
    exit 1
fi

SERVER="$1"
REMOTE_PATH="/opt/iabarber.sheriff"

echo "=== Deploying FAQ Fix to $SERVER ==="

# 1. Verify local files compile
echo "1. Verifying local files..."
python -m py_compile services/hair_faq_ai.py || exit 1
python -m py_compile web_app.py || exit 1
echo "✓ Local files compile successfully"

# 2. Deploy files
echo "2. Deploying files to server..."
scp services/hair_faq_ai.py ${SERVER}:${REMOTE_PATH}/services/
scp web_app.py ${SERVER}:${REMOTE_PATH}/
echo "✓ Files deployed"

# 3. Restart service on server
echo "3. Restarting service on server..."
ssh ${SERVER} << 'ENDSSH'
cd /opt/iabarber.sheriff

# Clear Python cache
echo "Clearing Python cache..."
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete

# Restart service
echo "Restarting iabarber.service..."
sudo systemctl restart iabarber.service

# Wait a bit
sleep 2

# Check status
echo "Checking service status..."
sudo systemctl status iabarber.service --no-pager -l

echo ""
echo "Recent logs:"
sudo journalctl -u iabarber.service -n 10 --no-pager
ENDSSH

echo ""
echo "=== Deployment Complete ==="
echo ""
echo "To verify endpoints work, run:"
echo "  curl -X POST http://YOUR_SERVER:8001/api/faq/ask -H 'Content-Type: application/json' -d '{\"question\": \"Тест\"}'"
echo ""
echo "To follow logs:"
echo "  ssh $SERVER 'sudo journalctl -u iabarber.service -f'"
