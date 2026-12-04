import { useEffect, useState } from 'react';
import { equipmentFor, type Experience } from './checklist';
import GearImage, { productImageUrl, type GearCategory } from './GearImage';

// Reference prices from Decathlon France's public product pages, not a live feed.
type CatalogProduct = { id: string; category: GearCategory; name: string; price: string; detail: string; url: string; imageUrl?: string };
const products: CatalogProduct[] = [
  { id: '8643795', category: 'surfboard', name: 'OLAIAN 100 reinforced 7’5” foam surfboard + leash', price: '€279.99', detail: 'An example beginner board; check its size and suitability for your weight.', url: 'https://www.decathlon.fr/p/surf-mousse-100-renforce-7-5-84-l-leash/332610/m8643795', imageUrl: 'https://contents.mediadecathlon.com/p2574582/k%24a8272a4c4b7026a40d690298cc9a3026/picture.jpg?f=1200x0&format=auto' },
  { id: '8882522', category: 'leash', name: 'Decathlon 500 7’ surf leash', price: '€19.99', detail: 'Choose a leash suited to your board and conditions.', url: 'https://www.decathlon.fr/p/leash-surf-7-500-diametre-7mm-noir/355022/c382m8882522', imageUrl: 'https://contents.mediadecathlon.com/p2793480/k%240504432e41f1f68706ce2db97778e6bc/picture.jpg?f=1200x0&format=auto' },
  { id: '8504033', category: 'wetsuit', name: 'OLAIAN 100 men’s 4/3 mm surf wetsuit', price: '€94.99', detail: 'Decathlon lists this wetsuit for water temperatures of 12–17°C.', url: 'https://www.decathlon.fr/p/combinaison-surf-100-backzip-neoprene-4-3-mm-homme-noire/302292/c381c177m8504033', imageUrl: 'https://contents.mediadecathlon.com/p2369697/k%24d6ca7c184c0e4f61c46cb38211006678/combinaison-surf-homme-neoprene-4slash3mm-900-zip-poitrine-noir.jpg' },
  { id: '8403090', category: 'boots', name: 'OLAIAN 500 3 mm surf boots', price: '€29.99', detail: 'For colder water and foot protection.', url: 'https://www.decathlon.fr/p/chaussons-surf-bottillons-500-neoprene-zip-3-mm-noir-gris/150594/c1m8403090', imageUrl: 'https://contents.mediadecathlon.com/p1355647/k%24b6694bdc9599f2931c4de6d46a2319b3/sq/neopren-sorf-ic-ayakkabisi-2-mm-grisiyah-500.jpg?f=800x0&format=auto' },

  { id: '8783788', category: 'surfboard', name: 'OLAIAN foam surfboard 7’ - 500 orange', price: '€139.99', detail: 'A 7-foot foam board designed for smaller waves; check the size and rider guidance.', url: 'https://www.decathlon.fr/p/planche-de-surf-mousse-7-500-orange/309242/c20m8783788', imageUrl: 'https://contents.mediadecathlon.com/p2574580/k%2491e287ad6e6695234efc788e6a0e80ad/picture.jpg?f=1200x0&format=auto' },
  { id: '8783791', category: 'surfboard', name: 'OLAIAN foam surfboard 7’8” - 500 blue', price: '€159.99', detail: 'A 7’8” foam board with fins and leash included.', url: 'https://www.decathlon.fr/p/planche-de-surf-mousse-7-8-500-bleu/309235/c5m8783791', imageUrl: 'https://contents.mediadecathlon.com/p2574582/k%24a8272a4c4b7026a40d690298cc9a3026/picture.jpg?f=1200x0&format=auto' },
  { id: '8643796', category: 'surfboard', name: 'OLAIAN reinforced 8’2” 100 L foam surfboard + leash', price: '€299.99', detail: 'A high-volume foam board intended to support adult learners over 65 kg.', url: 'https://www.decathlon.fr/p/surf-mousse-100-renforce-8-2-100-l-leash/332611/m8643796' },
  { id: '8403218', category: 'wetsuit', name: 'OLAIAN 100 men’s 1.5 mm surf shorty', price: '€24.99', detail: 'A light shorty wetsuit for warmer water above 21°C.', url: 'https://www.decathlon.fr/p/combinaison-surf-shorty-100-neoprene-1-5mm-homme-bleu-marine/170575/c364c218m8403218' },
  { id: '8646336', category: 'wetsuit', name: 'OLAIAN 900 men’s 4/3 mm surf wetsuit', price: '€139.99', detail: 'A full wetsuit listed for water temperatures of 12–17°C.', url: 'https://www.decathlon.fr/p/combinaison-surf-neoprene-4-3-mm-homme-900-noir/333328/c382m8646336', imageUrl: 'https://contents.mediadecathlon.com/p1554251/k%249dd3c3eebf92602ef08663c0bd20cd6a/picture.jpg?f=1000x0&format=auto' },
  { id: '8486156', category: 'boots', name: 'OLAIAN 500 low surf boots 2 mm', price: '€24.99', detail: 'Flexible 2 mm neoprene boots listed for water temperatures of 17–21°C.', url: 'https://www.decathlon.fr/p/chaussons-bas-surf-500-neoprene-2mm-gris-noir/179834/c1m8486156', imageUrl: 'https://contents.mediadecathlon.com/p1300267/k%246ee0d37da87cf809526f32efd2b21bbf/picture.jpg?f=1200x0&format=auto' },
  { id: '8981450', category: 'poncho', name: 'OLAIAN 500 adult surf poncho - Lumi green', price: '€24.99', detail: 'An absorbent poncho to help you change before and after a surf session.', url: 'https://www.decathlon.fr/p/poncho-de-plage-surf-adulte-a-partir-de-150-cm-500-lumi-vert/348742/c228c48c295m8981450', imageUrl: 'https://contents.mediadecathlon.com/p3019435/k%24e8c682f59a058b21be4c4189df459dc1/picture.jpg?f=1200x0&format=auto' },
];

export default function Equipment() {
  const [catalog, setCatalog] = useState(products);
  const [catalogSource, setCatalogSource] = useState('Curated Decathlon France links (not a live API feed)');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/surf/products', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Catalogue unavailable');
      const data: unknown = await response.json();
      if (typeof data !== 'object' || data === null || !('products' in data) || !Array.isArray(data.products)) throw new Error('Invalid catalogue');
      const entries: unknown[] = data.products;
      const next = products.map(product => {
        const match = entries.find((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null && 'id' in entry && entry.id === product.id);
        if (!match) return product;
        const price = typeof match.price === 'number' && Number.isFinite(match.price) && match.price >= 0 && match.currency === 'EUR'
          ? `€${match.price.toFixed(2)}` : product.price;
        return { ...product, name: typeof match.name === 'string' && match.name.trim() ? match.name : product.name, price, imageUrl: productImageUrl(match.imageUrl) ?? product.imageUrl };
      });
      setCatalog(next); setCatalogSource('Curated Decathlon links (API approval pending)');
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);
  const [experience, setExperience] = useState<Experience>('beginner');
  const [cold, setCold] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const [weight, setWeight] = useState('');
  const [temperature, setTemperature] = useState('');
  const items = equipmentFor('surf', experience, cold);
  const count = items.filter(item => checked.includes(item)).length;

  return <section className="panel" aria-labelledby="equipment-title">
    <p className="eyebrow dark">DECATHLON · SURF EQUIPMENT</p>
    <h2 id="equipment-title">Get ready to surf</h2>
    <p>Pack for the water and for warming up after your session.</p>
    <div className="field-row"><label>Experience<select value={experience} onChange={e => setExperience(e.target.value as Experience)}><option value="beginner">Beginner</option><option value="experienced">Experienced</option></select></label></div>
    <label className="check-line"><input type="checkbox" checked={cold} onChange={e => setCold(e.target.checked)}/> Cold conditions expected</label>
    <p role="status">{count} of {items.length} prepared</p><progress value={count} max={items.length}/>
    <ul className="checklist">{items.map(item => <li key={item}><label className="check-line"><input type="checkbox" checked={checked.includes(item)} onChange={e => setChecked(previous => e.target.checked ? [...previous, item] : previous.filter(v => v !== item))}/>{item}</label></li>)}</ul>
    <button className="secondary" onClick={() => setChecked([])}>Reset checklist</button>
    <h3>Decathlon surf gear</h3>
    <p className="muted">{catalogSource}. Example prices from indexed Decathlon France listings. These are not live prices: availability, size, shipping and prices can change and differ by country. Follow the links to check before buying.</p>
    <div className="field-row">
      <label>Body weight (kg)<input type="number" min="1" max="300" placeholder="Optional" value={weight} onChange={e => setWeight(e.target.value)}/></label>
      <label>Water temperature (°C)<input type="number" min="-2" max="40" placeholder="Optional" value={temperature} onChange={e => setTemperature(e.target.value)}/></label>
    </div>
    <p className="muted gear-guidance">These optional details help check two things: whether the example surfboard matches its published weight guidance, and whether the wetsuit is rated for your water temperature. Leave either field empty if you do not know it. They do not determine your full equipment needs.</p>
    <div className="field-row gear-search-row">
      <label>Search products<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search boards, wetsuits, boots…"/></label>
      <label>Category<select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option value="all">All categories</option><option value="surfboard">Surfboards</option><option value="leash">Leashes</option><option value="wetsuit">Wetsuits</option><option value="boots">Boots</option><option value="poncho">Ponchos</option></select></label>
    </div>
    <p className="muted" role="status">{catalog.filter(p => (categoryFilter === 'all' || p.category === categoryFilter) && (p.name.toLowerCase().includes(search.toLowerCase()) || p.detail.toLowerCase().includes(search.toLowerCase()))).length} products found</p>
    <div className="gear-product-grid">{catalog.filter(product => (categoryFilter === 'all' || product.category === categoryFilter) && (product.name.toLowerCase().includes(search.toLowerCase()) || product.detail.toLowerCase().includes(search.toLowerCase()))).map(product => <article className="gear-product-card" key={product.id}>
      <div className="gear-product-photo"><GearImage category={product.category} name={product.name} url={product.imageUrl}/><span className="gear-product-tag">SURFQUEST · {product.category.toUpperCase()}</span></div>
      <div className="gear-product-copy">
        <h3>{product.name}</h3>
        <p className="gear-product-description">{product.detail}</p>
        {product.category === 'surfboard' && weight !== '' && Number(weight) > 0 && Number(weight) <= 300 && <p className="gear-product-guidance">{Number(weight) < 65 ? 'Your weight is within Decathlon’s stated beginner range for this board (under 65 kg).' : 'Decathlon lists this board for beginner adults under 65 kg; ask for a more suitable board.'}</p>}
        {product.category === 'wetsuit' && temperature !== '' && Number(temperature) >= -2 && Number(temperature) <= 40 && <p className="gear-product-guidance">{Number(temperature) >= 12 && Number(temperature) <= 17 ? 'Your water temperature is within the listed range for this wetsuit.' : 'Your water temperature is outside the listed 12–17°C range; check alternatives and local advice.'}</p>}
        <div className="gear-product-purchase"><strong className="gear-product-price">{product.price}</strong><a className="gear-buy-button" href={product.url} target="_blank" rel="noreferrer">Buy Now <span aria-hidden="true">↗</span></a></div>
      </div>
    </article>)}</div>
    <p className="muted gear-api-disclaimer">Decathlon’s official product API requires approval before live catalogue access can be enabled. These curated Decathlon product links work now; once API access is approved, this catalogue can be switched to live products and prices. Prices and availability may change by country and over time.</p>
    <p className="muted">These links lead to Decathlon’s shop. Surf tokens in this demo cannot be used to pay for real products.</p>
  </section>;
}
