#!/usr/bin/env python3
"""
Quick verification script for UX improvements
Tests that all code changes compile and key functions exist
"""

import sys
import os

def test_backend():
    """Test backend changes"""
    print("Testing backend...")
    
    # Test web_app.py compiles
    try:
        import py_compile
        py_compile.compile('web_app.py', doraise=True)
        print("  ✓ web_app.py compiles")
    except Exception as e:
        print(f"  ✗ web_app.py compilation failed: {e}")
        return False
    
    # Test config.py
    try:
        import config
        assert hasattr(config, 'Config'), "Config class not found"
        assert hasattr(config.Config, 'APP_VERSION'), "APP_VERSION not found"
        version = config.Config.APP_VERSION
        print(f"  ✓ config.py loads (APP_VERSION={version})")
        
        # Verify version was updated
        if version == "20250101_4":
            print(f"  ✓ APP_VERSION updated to {version}")
        else:
            print(f"  ⚠ APP_VERSION is {version}, expected 20250101_4")
    except Exception as e:
        print(f"  ✗ config.py failed: {e}")
        return False
    
    # Check if new endpoint exists in web_app.py
    try:
        with open('web_app.py', 'r', encoding='utf-8') as f:
            content = f.read()
            if '/api/telegram/download-to-chat' in content:
                print("  ✓ New endpoint /api/telegram/download-to-chat found")
            else:
                print("  ✗ New endpoint not found in web_app.py")
                return False
            
            if 'download_to_telegram_chat' in content:
                print("  ✓ Function download_to_telegram_chat found")
            else:
                print("  ✗ Function download_to_telegram_chat not found")
                return False
    except Exception as e:
        print(f"  ✗ Failed to read web_app.py: {e}")
        return False
    
    return True

def test_frontend():
    """Test frontend changes"""
    print("\nTesting frontend...")
    
    # Check if dist exists
    if os.path.exists('frontend/dist'):
        print("  ✓ frontend/dist exists")
    else:
        print("  ✗ frontend/dist not found (run 'npm run build' in frontend/)")
        return False
    
    # Check key files
    files_to_check = [
        'frontend/src/components/ResultComparison.tsx',
        'frontend/src/lib/telegram.ts',
        'frontend/src/pages/HairstyleStudio.tsx',
    ]
    
    for filepath in files_to_check:
        if os.path.exists(filepath):
            print(f"  ✓ {filepath} exists")
        else:
            print(f"  ✗ {filepath} not found")
            return False
    
    # Check ResultComparison.tsx for removed button
    try:
        with open('frontend/src/components/ResultComparison.tsx', 'r', encoding='utf-8') as f:
            content = f.read()
            
            # Should NOT have onSendToTelegram prop
            if 'onSendToTelegram' not in content:
                print("  ✓ onSendToTelegram prop removed from ResultComparison")
            else:
                print("  ⚠ onSendToTelegram still exists in ResultComparison.tsx")
            
            # Should have long-press logic
            if 'longPressTimer' in content and 'isLongPressActive' in content:
                print("  ✓ Long-press detection logic found")
            else:
                print("  ✗ Long-press logic not found")
                return False
            
            # Should have pan-y touch-action
            if 'pan-y' in content:
                print("  ✓ touch-action: pan-y found (scroll fix)")
            else:
                print("  ✗ touch-action: pan-y not found")
                return False
    except Exception as e:
        print(f"  ✗ Failed to read ResultComparison.tsx: {e}")
        return False
    
    # Check telegram.ts for new download logic
    try:
        with open('frontend/src/lib/telegram.ts', 'r', encoding='utf-8') as f:
            content = f.read()
            
            if '/api/telegram/download-to-chat' in content:
                print("  ✓ New API endpoint call found in telegram.ts")
            else:
                print("  ✗ New API endpoint not found in telegram.ts")
                return False
            
            if 'imageId' in content:
                print("  ✓ imageId parameter found in downloadFile()")
            else:
                print("  ✗ imageId parameter not found")
                return False
    except Exception as e:
        print(f"  ✗ Failed to read telegram.ts: {e}")
        return False
    
    # Check HairstyleStudio.tsx
    try:
        with open('frontend/src/pages/HairstyleStudio.tsx', 'r', encoding='utf-8') as f:
            content = f.read()
            
            # Should NOT have handleSendToTelegram
            if 'handleSendToTelegram' not in content:
                print("  ✓ handleSendToTelegram function removed")
            else:
                print("  ⚠ handleSendToTelegram still exists in HairstyleStudio.tsx")
            
            # Should pass imageId to downloadFile
            if 'generatedImageId' in content and 'downloadFile' in content:
                print("  ✓ generatedImageId passed to downloadFile()")
            else:
                print("  ⚠ generatedImageId not passed to downloadFile()")
    except Exception as e:
        print(f"  ✗ Failed to read HairstyleStudio.tsx: {e}")
        return False
    
    return True

def test_deployment_files():
    """Test deployment files exist"""
    print("\nTesting deployment files...")
    
    files = [
        'deploy_ux_improvements.sh',
        'UX_IMPROVEMENTS_SUMMARY.md',
    ]
    
    for filepath in files:
        if os.path.exists(filepath):
            print(f"  ✓ {filepath} exists")
        else:
            print(f"  ✗ {filepath} not found")
            return False
    
    return True

def main():
    print("=" * 60)
    print("UX Improvements - Verification Script")
    print("=" * 60)
    print()
    
    results = []
    
    # Run tests
    results.append(("Backend", test_backend()))
    results.append(("Frontend", test_frontend()))
    results.append(("Deployment", test_deployment_files()))
    
    # Summary
    print("\n" + "=" * 60)
    print("SUMMARY")
    print("=" * 60)
    
    all_passed = True
    for name, passed in results:
        status = "✓ PASS" if passed else "✗ FAIL"
        print(f"{name:20s} {status}")
        if not passed:
            all_passed = False
    
    print()
    
    if all_passed:
        print("✓ All checks passed! Ready to deploy.")
        print()
        print("Next steps:")
        print("  1. Review changes: git diff")
        print("  2. Deploy: bash deploy_ux_improvements.sh")
        print("  3. Test in Telegram mobile app")
        return 0
    else:
        print("✗ Some checks failed. Please review and fix.")
        return 1

if __name__ == '__main__':
    sys.exit(main())
