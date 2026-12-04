export type Activity = 'beach' | 'surf' | 'cleanup';
export type Experience = 'beginner' | 'experienced';
export function equipmentFor(activity: Activity, experience: Experience, coldWater: boolean): string[] {
  const items = ['Water bottle', 'Sun protection', 'Weather-appropriate clothing', 'Charged phone in a dry pouch'];
  if (activity === 'surf') items.push('Suitable surfboard and leash', 'Wetsuit appropriate to local conditions', ...(experience === 'beginner' ? ['Qualified surf instructor or supervised session'] : ['Check board, leash and local conditions']));
  if (activity === 'cleanup') items.push('Protective gloves', 'Litter picker', 'Separate waste bags', 'Closed-toe shoes');
  if (activity === 'beach') items.push('Towel', 'Reusable bag for waste');
  if (coldWater) items.push('Warm dry layers for after the activity');
  return items;
}
