import * as THREE from 'three';

/**
 * Glossy water. The picture so far is copied to a texture; the water then shows it upside down
 * below the surface (a reflection) and wobbling through itself (what is under water), tinted blue.
 */
export const screen = { value: null as THREE.Texture | null }, screenOn = { value: 0 }, viewProjection = { value: new THREE.Matrix4() }, eye = { value: new THREE.Vector3() }, clock = { value: 0 };

const COMMON = /* glsl */`
uniform sampler2D uScreen; uniform float uOn, uTime, uSurf, uPlane; uniform mat4 uVP; uniform vec3 uEye, uDeep, uLight; varying vec3 vW;
vec2 toScreen(vec3 p) { vec4 c = uVP * vec4(p, 1.0); return clamp(c.xy / c.w * 0.5 + 0.5, 0.002, 0.998); }
`;
const VERT = /* glsl */`varying vec3 vW; uniform float uTime, uWave;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.y += (sin(w.x * 1.7 + uTime * 1.6) * 0.022 + sin(w.x * 3.1 - uTime * 2.1 + w.z) * 0.014) * uWave * uv.y; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRONT = /* glsl */`${COMMON}
void main() {
  float d = max(0.0, uSurf - vW.y), wob = sin(vW.y * 9.0 + uTime * 1.7 + sin(vW.x * 1.3) * 2.0) + 0.6 * sin(vW.y * 17.0 - uTime * 2.3 + vW.x);
  vec3 under = texture2D(uScreen, toScreen(vW + vec3(wob * 0.02, 0.0, 0.0))).rgb;
  vec3 over = texture2D(uScreen, toScreen(vec3(vW.x + wob * 0.035 * (0.3 + d), uSurf + d * 1.05, 0.0))).rgb;
  float deep = smoothstep(0.0, 4.0, d);
  vec3 tint = mix(uLight, uDeep, deep), c = mix(under, tint, uOn > 0.5 ? 0.42 + 0.3 * deep : 1.0);
  c = mix(c, over * mix(vec3(0.86, 0.95, 1.0), uDeep, 0.25), uOn * 0.5 * exp(-d * 0.42));
  float band = smoothstep(0.55, 1.0, sin(vW.x * 0.8 + vW.y * 1.6 + sin(vW.y * 2.0 + uTime * 0.5) * 0.8 + uTime * 0.25));
  c += band * 0.05 * (1.0 - deep) + smoothstep(0.075, 0.03, d) * 0.55 * vec3(0.9, 1.0, 1.0);
  gl_FragColor = vec4(c, uOn > 0.5 ? 1.0 : 0.72);
}`;
const TOP = /* glsl */`${COMMON}
void main() {
  float wob = sin(vW.x * 1.3 + uTime * 1.1 + vW.z * 6.0 + sin(vW.x * 0.7 - uTime * 0.4) * 1.5) + 0.7 * sin(vW.x * 1.9 - uTime * 1.5 - vW.z * 8.0 + sin(vW.x * 1.1) * 1.2);
  vec3 r = reflect(normalize(vW - uEye), normalize(vec3(wob * 0.012, 1.0, 0.0)));
  float t = r.z < -0.001 ? max(0.0, (uPlane - vW.z) / r.z) : 0.0;
  vec3 over = texture2D(uScreen, toScreen(vW + r * min(t, 60.0))).rgb;
  vec3 c = mix(uLight, uDeep, 0.25 + 0.1 * wob); c = mix(c, over * vec3(0.8, 0.93, 1.0), uOn * 0.62);
  c += smoothstep(1.3, 1.7, wob) * 0.1 * smoothstep(-1.0, 1.0, sin(vW.x * 0.9 + vW.z * 1.7 + uTime * 0.3));
  gl_FragColor = vec4(c, uOn > 0.5 ? 1.0 : 0.85);
}`;
function material(top: boolean, light: number, deep: number, plane: number) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: top ? TOP : FRONT, transparent: true, toneMapped: false,
    uniforms: { uScreen: screen, uOn: screenOn, uTime: clock, uVP: viewProjection, uEye: eye, uSurf: { value: 0 }, uPlane: { value: plane }, uWave: { value: 1 }, uLight: { value: srgb(light) }, uDeep: { value: srgb(deep) } } });
}
/** The shader writes finished screen colours, so these skip the usual conversion. */
const srgb = (c: number) => new THREE.Vector3(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);

/** A still sheet of shallow water on the hall floor, mirroring the wall behind it. */
export function sheet(x0: number, x1: number, z0: number, z1: number, y: number, plane: number, light: number, deep: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), material(true, light, deep, plane));
  (m.material as THREE.ShaderMaterial).uniforms.uWave.value = 0; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); return m;
}

/** One pool: a front face seen through and a rippling top. */
export class Pool extends THREE.Group {
  private front: THREE.Mesh; private top: THREE.Mesh;
  constructor(x: number, w: number, private bottom: number, zBack: number, zFront: number, light: number, deep: number) {
    super();
    const cols = Math.max(8, Math.round(w * 4));
    this.front = new THREE.Mesh(new THREE.PlaneGeometry(w, 1, cols, 1).translate(0, -0.5, 0), material(false, light, deep, 0)); this.front.position.set(x + w / 2, 0, zFront);
    this.top = new THREE.Mesh(new THREE.PlaneGeometry(w, zFront - zBack, cols, 3), material(true, light, deep, -0.3)); const uv = this.top.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1); this.top.geometry.rotateX(-Math.PI / 2); this.top.position.set(x + w / 2, 0, (zBack + zFront) / 2);
    this.top.renderOrder = 1; this.front.renderOrder = 2; this.add(this.top, this.front);
  }
  set(surface: number) {
    this.front.position.y = this.top.position.y = surface; this.front.scale.y = Math.max(0.01, surface - this.bottom);
    for (const m of [this.front, this.top]) (m.material as THREE.ShaderMaterial).uniforms.uSurf.value = surface;
  }
}
