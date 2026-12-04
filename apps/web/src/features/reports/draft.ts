/** UI input model, not an independent API schema. The final shared schema
 * from #6 must validate the mapped request before network delivery. */
import { CreateReportRequestSchema, REPORT_CATEGORIES } from '@ocean-pulse/shared/report';
export const categories = REPORT_CATEGORIES;
export type DraftCategory = typeof categories[number];
export interface ReportDraft { category: DraftCategory; description: string; locationMode: 'manual' | 'coordinates'; manual: string; latitude: string; longitude: string; observedAt: string }
export function draftPayload(draft: ReportDraft, clientReportId: string, now = Date.now()) {
  const description = draft.description.trim();
  if (!categories.includes(draft.category) || !description || description.length > 2000) throw new Error('Choose a category and describe your observation (1–2,000 characters).');
  const time = Date.parse(draft.observedAt);
  if (!Number.isFinite(time) || time > now + 300000) throw new Error('Choose a valid observation time, not more than five minutes in the future.');
  let location: { kind: 'manual'; description: string } | { kind: 'coordinates'; coordinates: { latitude: number; longitude: number } };
  if (draft.locationMode === 'manual') {
    const text = draft.manual.trim(); if (text.length < 3 || text.length > 200) throw new Error('Describe the location in 3–200 characters.');
    location = { kind: 'manual', description: text };
  } else {
    const latitude = Number(draft.latitude), longitude = Number(draft.longitude);
    if (!draft.latitude.trim() || !draft.longitude.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error('Enter valid latitude and longitude.');
    location = { kind: 'coordinates', coordinates: { latitude, longitude } };
  }
  return CreateReportRequestSchema.parse({ clientReportId, category: draft.category, description, location, observedAt: new Date(time).toISOString() });
}
export function localDateTime(now = new Date()): string {
  return new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
