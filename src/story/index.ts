import type { GameView } from '../render/view';
/**
 * Wordless scenes. intro: Lost Property wakes up. One short scene after each area is first passed.
 * ending: the plane lands, arrivals. goldending: every single bag, all the way home.
 */
export const SCENES = ['intro', 'checkin', 'belts', 'dutyfree', 'wetfloor', 'rooftop', 'ending', 'goldending'] as const;
export type SceneId = (typeof SCENES)[number];
/** Plays a scene on the shared canvas; resolves when it ends or is skipped. `ui` is an empty layer for a skip button and letterbox. */
export async function playScene(_view: GameView, _ui: HTMLElement, _id: SceneId, _opts: { calm: boolean }): Promise<void> {}
