import { useEffect, useState } from 'react';
import { equipmentFor, type Experience } from './checklist';
import GearImage, { productImageUrl, type GearCategory } from './GearImage';

// Reference prices from Decathlon France's public product pages, not a live feed.
type CatalogProduct = { id: string; category: GearCategory; name: string; price: string; detail: string; url: string; imageUrl?: string };
const products: CatalogProduct[] = [
  { id: '8643795', category: 'surfboard', name: 'OLAIAN 100 reinforced 7’5” foam surfboard + leash', price: '€279.99', detail: 'An example beginner board; check its size and suitability for your weight.', url: 'https://www.decathlon.fr/p/surf-mousse-100-renforce-7-5-84-l-leash/332610/m8643795' },
  { id: '8882522', category: 'leash', name: 'Decathlon 500 7’ surf leash', price: '€19.99', detail: 'Choose a leash suited to your board and conditions.', url: 'https://www.decathlon.fr/p/leash-surf-7-500-diametre-7mm-noir/355022/c382m8882522' },
  { id: '8504033', category: 'wetsuit', name: 'OLAIAN 100 men’s 4/3 mm surf wetsuit', price: '€94.99', detail: 'Decathlon lists this wetsuit for water temperatures of 12–17°C.', url: 'https://www.decathlon.fr/p/combinaison-surf-100-backzip-neoprene-4-3-mm-homme-noire/302292/c381c177m8504033' },
  { id: '8403090', category: 'boots', name: 'OLAIAN 500 3 mm surf boots', price: '€29.99', detail: 'For colder water and foot protection.', url: 'https://www.decathlon.fr/p/chaussons-surf-bottillons-500-neoprene-zip-3-mm-noir-gris/150594/c1m8403090' },
];

export default function Equipment() {
  const [catalog, setCatalog] = useState(products);
  const [catalogSource, setCatalogSource] = useState('Saved example catalogue');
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
        return { ...product, name: typeof match.name === 'string' && match.name.trim() ? match.name : product.name, price, imageUrl: productImageUrl(match.imageUrl) };
      });
      setCatalog(next); setCatalogSource('Catalogue loaded from Ocean Pulse');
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
    <div className="gear-product-grid">{catalog.map(product => <article className="gear-product-card" key={product.id}>
      <div className="gear-product-photo"><GearImage category={product.category} name={product.name} url={product.imageUrl}/><span className="gear-product-tag">SURFQUEST · {product.category.toUpperCase()}</span></div>
      <div className="gear-product-copy">
        <h3>{product.name}</h3>
        <p className="gear-product-description">{product.detail}</p>
        {product.category === 'surfboard' && weight !== '' && Number(weight) > 0 && Number(weight) <= 300 && <p className="gear-product-guidance">{Number(weight) < 65 ? 'Your weight is within Decathlon’s stated beginner range for this board (under 65 kg).' : 'Decathlon lists this board for beginner adults under 65 kg; ask for a more suitable board.'}</p>}
        {product.category === 'wetsuit' && temperature !== '' && Number(temperature) >= -2 && Number(temperature) <= 40 && <p className="gear-product-guidance">{Number(temperature) >= 12 && Number(temperature) <= 17 ? 'Your water temperature is within the listed range for this wetsuit.' : 'Your water temperature is outside the listed 12–17°C range; check alternatives and local advice.'}</p>}
        <div className="gear-product-purchase"><strong className="gear-product-price">{product.price}</strong><a className="gear-buy-button" href={product.url} target="_blank" rel="noreferrer">Buy Now <span aria-hidden="true">↗</span></a></div>
      </div>
    </article>)}</div>
    <p className="muted">These links lead to Decathlon’s shop. Surf tokens in this demo cannot be used to pay for real products.</p>
  </section>;
}
