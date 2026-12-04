import { useState } from 'react';

const shapes = {
  surfboard: 'M80 12C103 25 105 82 80 99C55 82 57 25 80 12ZM80 24V87M63 53H97M65 63H95',
  leash: 'M43 80C66 94 106 90 111 67C122 24 46 25 48 58C50 84 100 78 95 57C91 42 66 40 63 54M43 80L31 67L20 75L32 91Z',
  wetsuit: 'M69 17L56 24L36 58L48 65L62 43L64 65L59 101H74L80 76L86 101H101L96 65L98 43L112 65L124 58L104 24L91 17L84 23H76ZM80 28V55',
  boots: 'M44 23H64L63 61Q63 74 83 79Q94 83 88 93H37Q30 93 32 81ZM83 36H103L102 63Q103 72 122 78Q134 82 127 91H96M35 85H87M84 42L96 51',
  poncho: 'M55 18H105L124 38L112 53L103 43V101H57V43L48 53L36 38ZM65 18Q80 34 95 18M65 50H95',
} as const;

export type GearCategory = keyof typeof shapes;

export function productImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return;
    if (url.hostname === 'contents.mediadecathlon.com' ||
      (url.hostname === 'decathlon.gp' && url.pathname.startsWith('/cdn/shop/files/'))) return url.href;
  } catch { /* A malformed URL gets the offline illustration. */ }
}

export default function GearImage({ category, name, url }: { category: GearCategory; name: string; url?: string }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return <div className="gear-product-image">
    {url && url !== failedUrl
      ? <img src={url} alt={name} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)}/>
      : <svg viewBox="0 0 160 112" aria-hidden="true" focusable="false"><path d={shapes[category]} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round"/></svg>}
  </div>;
}
