import './editor.css';
import type { GameView } from '../render/view';
import type { LevelDef } from '../sim/types';
import { Editor } from './editor';
import { Library, type Store } from './library';
import { Home } from './home';

export interface EditorHost {
  view: GameView; ui: HTMLElement;
  /** Saved player levels, newest first. */
  load(): LevelDef[]; save(levels: LevelDef[]): void;
  /** Plays a level through the normal game and comes back with how it went. */
  test(level: LevelDef): Promise<{ passed: boolean; gold: boolean }>;
  exit(): void;
}
function store(): Store | null { try { return window.localStorage; } catch { return null; } }

/**
 * Opens the level editor in `ui` over the shared canvas: first the player's levels, then the workbench.
 * While it is open it draws the picture itself, except during `test`, when it takes its page away and waits.
 */
export function openEditor(host: EditorHost): void {
  const library = new Library(host, store());
  const home: Home = new Home(host.ui, host.view.canvas, library, {
    exit: () => { home.hide(); host.exit(); },
    edit: (def) => {
      home.hide();
      const editor: Editor = new Editor(host, def, {
        save: (d) => library.put(d), solved: (d) => library.isSolved(d), won: (d) => library.setSolved(d), export: (d) => home.exportLevel(d),
        leave: () => { const id = editor.doc.def.id; editor.stop(); home.show(id); },
      });
      editor.start(true);
    },
  });
  home.show();
}
