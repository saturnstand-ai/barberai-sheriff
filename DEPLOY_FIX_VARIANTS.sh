#!/bin/bash
# Deployment script to fix /api/styles variants field issue

echo "=== Deploying web_app.py fix for variants field ==="

# 1. Backup existing file on server
echo "Step 1: Creating backup..."
sudo cp /opt/iabarber.sheriff/web_app.py /opt/iabarber.sheriff/web_app.py.bak_$(date +%Y%m%d_%H%M%S)

# 2. Upload new web_app.py (run this from local machine first)
# scp c:\Users\MSI\Desktop\ai-barber-bot-sherif\web_app.py user@server:/tmp/web_app.py

# 3. Copy to production location
echo "Step 2: Deploying new web_app.py..."
sudo cp /tmp/web_app.py /opt/iabarber.sheriff/web_app.py

# 4. Fix ownership
echo "Step 3: Fixing ownership..."
sudo chown caddy:caddy /opt/iabarber.sheriff/web_app.py

# 5. Restart service
echo "Step 4: Restarting iabarber.service..."
sudo systemctl restart iabarber.service

# 6. Wait for service to start
echo "Step 5: Waiting for service to start..."
sleep 3

# 7. Check service status
echo "Step 6: Checking service status..."
sudo systemctl status iabarber.service --no-pager -l

# 8. Verify variants are returned
echo ""
echo "=== Verification: Checking if variants field is present ==="
curl -s http://127.0.0.1:8001/api/styles | python3 -c "import sys,json; d=json.load(sys.stdin); result=[(s['id'], s.get('variants')) for s in d['styles'] if s.get('variants')]; print('Styles with variants:', result); print('SUCCESS!' if result else 'FAILED: No variants found')"

echo ""
echo "=== Deployment complete ==="
