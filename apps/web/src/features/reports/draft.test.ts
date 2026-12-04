import { describe, expect, it } from 'vitest';
import { draftPayload, type ReportDraft } from './draft';
const draft: ReportDraft = { category:'plastic',description:'  Bottles  ',locationMode:'manual',manual:'North beach',latitude:'',longitude:'',observedAt:'2026-12-03T20:00:00Z' };
const now=Date.parse('2026-12-04T00:00:00Z');
describe('report form mapping', () => {
  it('maps manual fields and preserves the client ID', () => expect(draftPayload(draft,'b8f3b67d-6f2c-4b2e-9f9b-9e8f9c8a1234',now)).toMatchObject({clientReportId:'b8f3b67d-6f2c-4b2e-9f9b-9e8f9c8a1234',description:'Bottles',location:{kind:'manual',description:'North beach'},observedAt:'2026-12-03T20:00:00.000Z'}));
  it('accepts zero coordinates', () => expect(draftPayload({...draft,locationMode:'coordinates',latitude:'0',longitude:'0'},'b8f3b67d-6f2c-4b2e-9f9b-9e8f9c8a1234',now).location).toEqual({kind:'coordinates',coordinates:{latitude:0,longitude:0}}));
  it('rejects empty coordinates and future times', () => { expect(() => draftPayload({...draft,locationMode:'coordinates',latitude:'',longitude:'0'},'b8f3b67d-6f2c-4b2e-9f9b-9e8f9c8a1234',now)).toThrow(); expect(() => draftPayload({...draft,observedAt:'2026-12-04T00:06:00Z'},'b8f3b67d-6f2c-4b2e-9f9b-9e8f9c8a1234',now)).toThrow(); });
});
