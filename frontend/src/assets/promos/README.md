# Promo Images

Place the following promo images in this directory:
- IMG_7634.PNG - First haircut promo
- IMG_7635.PNG - Father + son promo
- IMG_7636.PNG - Student discount promo

## Naming Conventions

Images are automatically loaded through `import.meta.glob` in `PromotionsPage.tsx`.

### Current Files:
- `IMG_7634.PNG` or `IMG_7634.png` — First haircut promo
- `IMG_7635.PNG` or `IMG_7635.png` — Father + son promo
- `IMG_7636.PNG` or `IMG_7636.png` — Student discount promo

### Adding a New Promotion:

1. Add an image to this directory with a clear name (e.g., `promo_summer_2024.png`)
2. In `PromotionsPage.tsx`, add a new card to the `PROMOTIONS` array:
   ```typescript
   {
     id: 'summer-promo',
     title: 'Summer Promotion',
     description: '20% off all services',
     price: '800 ₽',
     imageKey: 'promo_summer_2024', // file name WITHOUT extension
   }
   ```

### Supported Formats:
- PNG, JPG, JPEG, WebP, SVG

### Fallback:
If an image is not found or fails to load, a 🎁 emoji is automatically displayed.

### Recommendations:
- Image size: 300x300px or larger
- Format: square image (1:1)
- File size: up to 500KB for fast loading

The PromotionsPage component will gracefully handle missing images by showing a 🎁 emoji fallback.
