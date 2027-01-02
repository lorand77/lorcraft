// What a player can set on the settings screen. Kept in the browser: a phone and a PC want different things.
export interface Settings {
  /** View distance in columns of 16 blocks. */
  far: number; shadows: boolean; sharp: number; /** At most so many pictures a second; 0: as many as the screen can. */ fps: number;
  /** 1 = normal. */
  mouse: number; touch: number;
  /** On a phone: jump by itself, and what a quick tap does. */
  hop: boolean; tapPlaces: boolean;
  /** 0 = no sound. */
  volume: number;
}
export const PRESETS = {
  low: { far: 5, shadows: false, sharp: 1 },
  medium: { far: 7, shadows: false, sharp: 1.5 },
  high: { far: 10, shadows: true, sharp: 2 },
} as const;
/** What can be chosen for `fps`. */
export const PACES = [60, 30, 0] as const;
export type Preset = keyof typeof PRESETS;
export const presetOf = (s: Settings): Preset | 'custom' => (Object.keys(PRESETS) as Preset[]).find(k => PRESETS[k].far === s.far && PRESETS[k].shadows === s.shadows && PRESETS[k].sharp === s.sharp) ?? 'custom';

/** A phone or tablet: a finger is the main way to point. */
export const isPhone = (): boolean => matchMedia('(pointer: coarse)').matches;
const clamp = (v: unknown, lo: number, hi: number, usual: number): number => typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : usual;
export function loadSettings(): Settings {
  const usual: Settings = { ...PRESETS[isPhone() ? 'medium' : 'high'], fps: PACES[0], mouse: 1, touch: 1, hop: true, tapPlaces: false, volume: 0.6 };
  let s: Partial<Settings> = {};
  try { s = JSON.parse(localStorage.getItem('lorcraft-settings') ?? '{}') as Partial<Settings>; } catch { /* the usual ones */ }
  const yes = (v: unknown, d: boolean): boolean => typeof v === 'boolean' ? v : d;
  return { far: Math.round(clamp(s.far, 4, 20, usual.far)), shadows: yes(s.shadows, usual.shadows), sharp: clamp(s.sharp, 0.5, 3, usual.sharp), fps: PACES.find(n => n === s.fps) ?? usual.fps,
    mouse: clamp(s.mouse, 0.2, 3, 1), touch: clamp(s.touch, 0.2, 3, 1), hop: yes(s.hop, true), tapPlaces: yes(s.tapPlaces, false), volume: clamp(s.volume, 0, 1, 0.6) };
}
export function keepSettings(s: Settings): void { try { localStorage.setItem('lorcraft-settings', JSON.stringify(s)); } catch { /* private window */ } }
