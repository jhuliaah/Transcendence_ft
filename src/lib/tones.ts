// A stable color per id, so the same community or person always looks the same on every screen.
// Green and red are left out on purpose: they only mean vote, success and error.
export const TONES = ['gold', 'blue', 'navy', 'steel'] as const;
export type Tone = (typeof TONES)[number];

export function stableTone(id: string): Tone {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

export const TONE_CLASSES: Record<Tone, string> = {
  gold: 'bg-gold-500 text-gold-900',
  blue: 'bg-blue-800 text-white',
  navy: 'bg-navy-800 text-white',
  steel: 'bg-steel-600 text-white'
};
