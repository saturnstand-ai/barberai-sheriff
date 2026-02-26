/**
 * Image processing utilities for fixing iOS camera mirroring
 */

/**
 * Fixes iOS front camera mirroring by flipping the image horizontally
 * @param file - Original image file
 * @returns Promise<File> - Corrected image file
 */
export async function fixIOSCameraMirroring(file: File): Promise<File> {
  console.log('[fixIOSCameraMirroring] 🔄 Starting to fix mirrored photo...');
  console.log('[fixIOSCameraMirroring] File:', file.name, file.type, file.size);
  
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();

    reader.onload = (e) => {
      console.log('[fixIOSCameraMirroring] ✅ File read as data URL');
      
      img.onload = () => {
        console.log('[fixIOSCameraMirroring] ✅ Image loaded, dimensions:', img.width, 'x', img.height);
        
        // Create canvas with same dimensions
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          console.error('[fixIOSCameraMirroring] ❌ Failed to get canvas context');
          reject(new Error('Failed to get canvas context'));
          return;
        }

        console.log('[fixIOSCameraMirroring] 🔄 Flipping image horizontally...');
        
        // Flip horizontally
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0);

        console.log('[fixIOSCameraMirroring] ✅ Image flipped, converting to blob...');

        // Convert back to file
        canvas.toBlob((blob) => {
          if (!blob) {
            console.error('[fixIOSCameraMirroring] ❌ Failed to create blob');
            reject(new Error('Failed to create blob'));
            return;
          }

          const correctedFile = new File([blob], file.name, {
            type: file.type,
            lastModified: Date.now(),
          });

          console.log('[fixIOSCameraMirroring] ✅ Corrected file created:', correctedFile.size, 'bytes');
          resolve(correctedFile);
        }, file.type || 'image/jpeg', 0.95);
      };

      img.onerror = () => {
        console.error('[fixIOSCameraMirroring] ❌ Failed to load image');
        reject(new Error('Failed to load image'));
      };
      
      img.src = e.target?.result as string;
    };

    reader.onerror = () => {
      console.error('[fixIOSCameraMirroring] ❌ Failed to read file');
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsDataURL(file);
  });
}

/**
 * Detects if device is iOS
 */
export function isIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const userAgent = window.navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(userAgent);
}
