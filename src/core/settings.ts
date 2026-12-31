/** What the player has chosen in the settings. The same for every saved game. */
export interface Settings { volume: number; effects: number; voices: number; air: number; music: number; mouse: number; invert: boolean; fov: number; sharp: 'auto' | 'high' | 'fast'; subtitles: boolean; radar: boolean; }
const KEY = 'overnight-ban-settings', START: Settings = { volume: .8, effects: 1, voices: 1, air: .7, music: .6, mouse: 1, invert: false, fov: 62, sharp: 'auto', subtitles: true, radar: true };
export const settings: Settings = { ...START }; try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); for (const k of Object.keys(START) as (keyof Settings)[]) if (typeof s[k] === typeof START[k]) (settings as unknown as Record<string, unknown>)[k] = s[k]; } catch { /* the ones above */ }
export const keepSettings = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* until the page closes */ } };
