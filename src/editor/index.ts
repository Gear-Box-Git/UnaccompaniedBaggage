import type { GameView } from '../render/view';
import type { LevelDef } from '../sim/types';
export interface EditorHost {
  view: GameView; ui: HTMLElement;
  /** Saved player levels, newest first. */
  load(): LevelDef[]; save(levels: LevelDef[]): void;
  /** Plays a level through the normal game and comes back with how it went. */
  test(level: LevelDef): Promise<{ passed: boolean; gold: boolean }>;
  exit(): void;
}
/** Opens the level editor in `ui` over the shared canvas. */
export function openEditor(_host: EditorHost): void {}
