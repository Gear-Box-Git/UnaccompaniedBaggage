/** Contract for sound. Everything is synthesised; it listens to the signals in app/bus.ts and is told nothing else. */
export type Bus = 'master' | 'music' | 'effects' | 'steps';
/** Call from the first key press or click (browsers need one). Safe to call again. */
export function initAudio(): void {}
/** 0 to 1. */
export function setVolume(_bus: Bus, _v: number): void {}
/** Stops everything when the window is hidden. */
export function setSuspended(_s: boolean): void {}
