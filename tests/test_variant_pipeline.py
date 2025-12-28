#!/usr/bin/env python3
"""
Test script to verify that variant parameter actually changes the prompt.
Usage: python tests/test_variant_pipeline.py [--server URL]

This script:
1. Sends two requests with same style_id but different variants
2. Compares X-Prompt-Hash headers
3. Verifies that different variants produce different prompts
"""

import argparse
import sys
import os
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).parent.parent))

def test_variant_translation():
    """Test that all variants from styles.json are properly translated."""
    import json
    from services.ai_images import translate_variant, normalize_variant_ru
    
    # Load styles.json
    styles_path = Path(__file__).parent.parent / "data" / "styles.json"
    if not styles_path.exists():
        print(f"ERROR: {styles_path} not found")
        return False
    
    with open(styles_path, 'r', encoding='utf-8') as f:
        styles = json.load(f)
    
    all_variants = []
    for style in styles:
        if "variants" in style:
            for v in style["variants"]:
                all_variants.append((style["id"], v))
    
    print(f"\n=== Testing {len(all_variants)} variants from styles.json ===\n")
    
    failed = []
    passed = []
    
    for style_id, variant in all_variants:
        normalized = normalize_variant_ru(variant)
        translated = translate_variant(variant)
        
        if translated and translated.get("constraint"):
            passed.append((style_id, variant, normalized, translated.get("en", "")))
            print(f"✓ {style_id}: '{variant}' -> '{normalized}' -> '{translated.get('en', '')}'")
        else:
            failed.append((style_id, variant, normalized))
            print(f"✗ {style_id}: '{variant}' -> '{normalized}' -> NO TRANSLATION")
    
    print(f"\n=== Results: {len(passed)} passed, {len(failed)} failed ===")
    
    if failed:
        print("\nFailed variants (need to add to VARIANT_CONSTRAINTS):")
        for style_id, variant, normalized in failed:
            print(f"  - {style_id}: '{variant}' (normalized: '{normalized}')")
        return False
    
    return True


def test_prompt_hash_differs():
    """Test that different variants produce different prompt hashes."""
    from services.ai_images import (
        build_single_photo_prompt,
        compute_prompt_hash,
        HAIR_TRYON_SYSTEM_PROMPT,
        build_hair_tryon_user_prompt,
        determine_tryon_mode,
        build_variant_constraint_block,
    )
    
    print("\n=== Testing prompt hash differences ===\n")
    
    # Test case: messy_style with different variants
    style_id = "messy_style"
    variants = ["Короткие волосы", "Средние волосы", "Длинные волосы"]
    
    hashes = {}
    for variant in variants:
        # Build prompt with variant
        prompt = build_single_photo_prompt(
            style_id=style_id,
            style_description="messy textured style",
            variant=variant,
        )
        
        # Add system prompt for full hash
        full_prompt = HAIR_TRYON_SYSTEM_PROMPT.strip() + "\n" + prompt
        hash_val = compute_prompt_hash(full_prompt)
        hashes[variant] = hash_val
        
        # Check variant block
        variant_block = build_variant_constraint_block(variant)
        has_constraint = bool(variant_block and "MUST" in variant_block)
        
        print(f"Variant: '{variant}'")
        print(f"  Hash: {hash_val}")
        print(f"  Has constraint block: {has_constraint}")
        print()
    
    # Verify all hashes are different
    unique_hashes = set(hashes.values())
    if len(unique_hashes) == len(variants):
        print(f"✓ All {len(variants)} variants produce different prompt hashes")
        return True
    else:
        print(f"✗ ERROR: Some variants produce same hash!")
        print(f"  Unique hashes: {len(unique_hashes)}, Expected: {len(variants)}")
        return False


def test_api_endpoint(server_url: str, test_image_path: str = None):
    """Test the actual API endpoint with different variants."""
    import requests
    
    print(f"\n=== Testing API endpoint at {server_url} ===\n")
    
    # Check if test image exists
    if test_image_path and Path(test_image_path).exists():
        image_path = Path(test_image_path)
    else:
        # Try default locations
        for p in ["tests/assets/selfie.jpg", "test_image.png", "tests/test.jpg"]:
            if Path(p).exists():
                image_path = Path(p)
                break
        else:
            print("WARNING: No test image found. Skipping API test.")
            print("  Create tests/assets/selfie.jpg to enable API testing.")
            return None
    
    print(f"Using test image: {image_path}")
    
    style_id = "messy_style"
    variants = ["Короткие волосы", "Длинные волосы"]
    
    results = {}
    
    for variant in variants:
        print(f"\nTesting variant: '{variant}'...")
        
        try:
            with open(image_path, 'rb') as f:
                files = {'photo': (image_path.name, f, 'image/jpeg')}
                data = {
                    'style_id': style_id,
                    'variant': variant,
                }
                
                response = requests.post(
                    f"{server_url}/api/hairstyle/try",
                    files=files,
                    data=data,
                    timeout=120
                )
            
            results[variant] = {
                'status': response.status_code,
                'prompt_hash': response.headers.get('X-Prompt-Hash', ''),
                'variant_applied': response.headers.get('X-Variant-Applied', ''),
                'size': len(response.content) if response.status_code == 200 else 0,
            }
            
            print(f"  Status: {response.status_code}")
            print(f"  X-Prompt-Hash: {results[variant]['prompt_hash']}")
            print(f"  X-Variant-Applied: {results[variant]['variant_applied']}")
            print(f"  Response size: {results[variant]['size']} bytes")
            
            # Save result image
            if response.status_code == 200:
                safe_variant = variant.replace(" ", "_").replace("/", "_")
                out_path = f"/tmp/out_{safe_variant}.jpg"
                with open(out_path, 'wb') as f:
                    f.write(response.content)
                print(f"  Saved to: {out_path}")
                
        except Exception as e:
            print(f"  ERROR: {e}")
            results[variant] = {'status': 'error', 'error': str(e)}
    
    # Compare hashes
    print("\n=== Hash Comparison ===")
    hashes = [r.get('prompt_hash', '') for r in results.values() if r.get('prompt_hash')]
    
    if len(set(hashes)) == len(hashes) and len(hashes) > 1:
        print(f"✓ All {len(hashes)} variants have different prompt hashes")
        return True
    elif len(hashes) == 0:
        print("✗ No prompt hashes received (check server logs)")
        return False
    else:
        print(f"✗ Some variants have same hash: {hashes}")
        return False


def main():
    parser = argparse.ArgumentParser(description='Test variant pipeline')
    parser.add_argument('--server', default='http://localhost:8001', help='Server URL')
    parser.add_argument('--image', help='Path to test image')
    parser.add_argument('--skip-api', action='store_true', help='Skip API test')
    args = parser.parse_args()
    
    print("=" * 60)
    print("VARIANT PIPELINE TEST")
    print("=" * 60)
    
    # Test 1: Translation
    test1_ok = test_variant_translation()
    
    # Test 2: Prompt hash
    test2_ok = test_prompt_hash_differs()
    
    # Test 3: API (optional)
    test3_ok = None
    if not args.skip_api:
        test3_ok = test_api_endpoint(args.server, args.image)
    
    # Summary
    print("\n" + "=" * 60)
    print("SUMMARY")
    print("=" * 60)
    print(f"Translation test: {'PASS' if test1_ok else 'FAIL'}")
    print(f"Prompt hash test: {'PASS' if test2_ok else 'FAIL'}")
    if test3_ok is not None:
        print(f"API endpoint test: {'PASS' if test3_ok else 'FAIL'}")
    else:
        print("API endpoint test: SKIPPED")
    
    # Exit code
    if test1_ok and test2_ok and (test3_ok is None or test3_ok):
        print("\n✓ All tests passed!")
        return 0
    else:
        print("\n✗ Some tests failed!")
        return 1


if __name__ == "__main__":
    sys.exit(main())
