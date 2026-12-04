import { describe, expect, it } from 'vitest';
import { parseConditions } from './coastal/conditionsData';
import { equipmentFor } from './equipment/checklist';
describe('marine forecast parser', () => {
  it('preserves real zero readings and missing values', () => expect(parseConditions({ current: { time: '2026-12-04T10:00', wave_height: 0, wave_period: 6, swell_wave_height: null } })).toMatchObject({ waveHeight: 0, wavePeriod: 6, swellHeight: null, seaTemperature: null }));
  it('rejects an entirely missing forecast', () => expect(() => parseConditions({ current: { time: '2026-12-04T10:00' } })).toThrow());
  it('rejects malformed data', () => expect(() => parseConditions(null)).toThrow());
});
describe('adaptive equipment checklist', () => {
  it('recommends supervision for beginner surfers', () => expect(equipmentFor('surf','beginner',false)).toContain('Qualified surf instructor or supervised session'));
  it('adds cleanup equipment and cold-weather layers', () => expect(equipmentFor('cleanup','experienced',true)).toEqual(expect.arrayContaining(['Protective gloves','Warm dry layers for after the activity'])));
});
