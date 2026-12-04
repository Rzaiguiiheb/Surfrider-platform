import { useState } from 'react';
import { equipmentFor, type Activity, type Experience } from './checklist';
export default function Equipment() {
  const [activity,setActivity] = useState<Activity>('surf');
  const [experience,setExperience] = useState<Experience>('beginner');
  const [cold,setCold] = useState(false);
  const [checked,setChecked] = useState<string[]>([]);
  const items = equipmentFor(activity,experience,cold);
  const count = items.filter(item => checked.includes(item)).length;
  return <section className="panel" aria-labelledby="equipment-title"><p className="eyebrow dark">EQUIPMENT GUIDE</p><h2 id="equipment-title">Prepare your adventure</h2><p>A practical, adaptive checklist. Recommendations are general guidance, not a live retailer catalogue.</p>
  <div className="field-row"><label>Activity<select value={activity} onChange={e => setActivity(e.target.value as Activity)}><option value="surf">Surfing</option><option value="beach">Beach visit</option><option value="cleanup">Coastal cleanup</option></select></label><label>Experience<select value={experience} onChange={e => setExperience(e.target.value as Experience)}><option value="beginner">Beginner</option><option value="experienced">Experienced</option></select></label></div>
  <label className="check-line"><input type="checkbox" checked={cold} onChange={e => setCold(e.target.checked)}/> Cold conditions expected</label>
  <p role="status">{count} of {items.length} prepared</p><progress value={count} max={items.length}/><ul className="checklist">{items.map(item => <li key={item}><label className="check-line"><input type="checkbox" checked={checked.includes(item)} onChange={e => setChecked(previous => e.target.checked ? [...previous,item] : previous.filter(v => v !== item))}/>{item}</label></li>)}</ul>
  <button className="secondary" onClick={() => setChecked([])}>Reset checklist</button></section>;
}
