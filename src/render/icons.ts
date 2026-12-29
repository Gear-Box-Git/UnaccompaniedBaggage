import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ITEM_KINDS, type ItemKind } from '../sim/types';
import { buildItem } from './items';

const NAMES: Record<ItemKind, string> = { ladder: 'Ladder', umbrella: 'Umbrella', spring: 'Spring', fan: 'Fan', duck: 'Rubber duck', balloons: 'Balloons', cactus: 'Cactus', magnet: 'Magnet', clock: 'Alarm clock' };
export const itemName = (k: ItemKind) => NAMES[k];

let made: Record<ItemKind, string> | null = null;
/** Pictures of the item models themselves, so the shelf always matches the game. */
export function itemIcons(size = 176): Record<ItemKind, string> {
  if (made) return made;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false); r.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 50), pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.6;
  const sun = new THREE.DirectionalLight(0xfff4e4, 2.4); sun.position.set(3, 5, 6); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb8b0a8, 1));
  const out = {} as Record<ItemKind, string>;
  for (const k of ITEM_KINDS) {
    const g = buildItem(k); g.rotation.y = k === 'ladder' ? 0.3 : -0.25; if (k === 'ladder') g.rotation.z = -0.5;
    g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const d = (Math.max(s.x, s.y) * 0.56) / Math.tan((10 * Math.PI) / 180) + s.z / 2;
    cam.position.set(c.x, c.y + d * 0.12, c.z + d); cam.lookAt(c);
    scene.add(g); r.render(scene, cam); out[k] = r.domElement.toDataURL('image/png'); scene.remove(g);
  }
  pm.dispose(); r.dispose(); r.forceContextLoss();
  return (made = out);
}
