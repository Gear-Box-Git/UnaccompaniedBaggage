import type { Level } from '../sim/level';
import type { Theme } from './themes';
import { belts, checkin, wetfloor } from './areas/halls';
import { cargo } from './areas/cargo';
import { Kit, type Backdrop } from './areas/kit';
import { roof } from './areas/roof';
import { shop } from './areas/shop';

export type { Backdrop };
const BUILD: Record<Theme['backdrop'], (k: Kit) => Backdrop> = { terminal: checkin, hall: belts, shop, flood: wetfloor, roof, hold: cargo };
/** What is behind and below the level. Each area has its own builder; the level's id decides the details. */
export const buildBackdrop = (L: Level, T: Theme): Backdrop => BUILD[T.backdrop](new Kit(L, T));
