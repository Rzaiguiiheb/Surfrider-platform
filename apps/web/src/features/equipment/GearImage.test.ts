import { describe, expect, it } from 'vitest';
import { productImageUrl } from './GearImage';

describe('catalogue image URLs', () => {
  it('accepts Decathlon media and shop file URLs', () => {
    const media = 'https://contents.mediadecathlon.com/p1/picture.jpg?f=640x0';
    const shop = 'https://decathlon.gp/cdn/shop/files/photo.jpg?width=640';
    expect(productImageUrl(media)).toBe(media);
    expect(productImageUrl(shop)).toBe(shop);
  });

  it('rejects malformed URLs, other hosts and paths, and insecure schemes', () => {
    for (const url of [null, '/photo.jpg', 'javascript:alert(1)',
      'https://contents.mediadecathlon.com.example.org/picture.jpg',
      'https://example.org/picture.jpg', 'http://contents.mediadecathlon.com/picture.jpg',
      'https://decathlon.gp/checkout', 'https://name@contents.mediadecathlon.com/picture.jpg',
      'https://contents.mediadecathlon.com:8080/picture.jpg']) expect(productImageUrl(url)).toBeUndefined();
  });
});
