// What the rare guests' drawings share (rare-guests.js): a herd's own picture in the river, a painted thing that isn't an animal, where a guest can
// stand or float, and the plane's own place, for what rides on it. Fetched only with a flight that has a guest.

import * as THREE from 'three';
import { canStand } from '../life/footing.js';
import { LAND } from '../life/landmap.js';
import { clamp, ease, keeper, mix, outOfWords } from '../life/rig.js';
import { BENT, HAND, OVER, PAINT, pigment, WASHED } from '../paint.js';

/** The land's own map is made after the guests are (index.js): a material that reads it takes it as it's compiled. */
export function readsLand(material, U) {
    material.onBeforeCompile = function takesLand() {
        for (const name of ['uLand', 'uLandAt', 'uBrook', 'uBrookAt']) this.uniforms[name] = U[name];
    };
    return material;
}

/** A thing upside down in the water at `uLevel`: how much of it is seen there, broken into the river's own strokes, and only where the eye meets water. After PAINT and LAND. */
export const IMAGE = /* glsl */ `
uniform float uLevel;
float imageAt(vec3 w) {
    float down = (cameraPosition.y - uLevel) / max(cameraPosition.y - w.y, 0.01);
    vec2 meets = mix(cameraPosition.xz, w.xz, clamp(down, 0.0, 1.0));
    float wet = smoothstep(0.25, -0.6, landAt(meets).g) * step(w.y, uLevel);
    float strokes = smoothstep(0.3, 0.56, nz(vec2(w.x * 0.05, w.y * 0.3 + uTime * 0.03)).g + 0.14);
    return wet * strokes * exp(-max(uLevel - w.y, 0.0) * 0.055);
}
`;
export const RIPPLED = 'w.y = 2.0 * uLevel - w.y; w.x += sin(w.y * 2.1 + uTime) * 0.07 * min(uLevel - w.y + 0.4, 3.0);';

/** A baked herd's own paint, that can be washed in (`wash`, 0 to 1) and hold a light of its own (`glow`, 0 to 1): `{ wash, glow }`, uniforms. `bill`: whatever's past its dark points is a swan's orange. */
export function softly(herd, { keep, bill = false }) {
    const own = herd.mesh.material;
    const [wash, glow] = [{ value: 1 }, { value: own.uniforms.uOwn.value }];
    herd.mesh.material = keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { ...own.uniforms, uIn: wash, uOwn: glow }, vertexShader: bill ? own.vertexShader.replace('mix(aPoints, vec3(0.97, 0.94, 0.88), aPaint - 1.0)', 'vec3(0.85, 0.42, 0.16)') : own.vertexShader,
        fragmentShader: own.fragmentShader.replace('void main() {', `uniform float uIn;\nvoid main() {\n    ${WASHED}`),
    }));
    return { wash, glow };
}

/** A baked herd (life/rig.js) seen in the water it swims on or flies over: it shares the herd's own numbers, so there's nothing to keep in step. */
export function imageOf(herd, level, { scene, U, keep, strong = 0.6 }) {
    const { material, geometry } = herd.mesh;
    const image = readsLand(keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide, ...OVER, depthTest: false,
        uniforms: { ...material.uniforms, uLevel: { value: level } },
        vertexShader: material.vertexShader.replace('void main() {', 'uniform float uLevel;\nvoid main() {').replace('vNormal = all * n; vWorld = w;', `${RIPPLED} vNormal = all * n; vWorld = w;`),
        fragmentShader: material.fragmentShader.replace('void main() {', `${LAND}\n${IMAGE}\nvoid main() {\n    float seen = imageAt(vWorld); if (seen < 0.02) discard;`).replace('gl_FragColor = vec4(inAir(c, vWorld, vDist), 1.0);', `gl_FragColor = vec4(inAir(c * 0.86, vWorld, vDist), ${strong.toFixed(2)} * seen);`),
    })), U);
    const mesh = new THREE.Mesh(geometry, image);
    mesh.frustumCulled = false;
    mesh.renderOrder = -4.9;
    scene.add(mesh);
    return mesh;
}

/**
 * Paint for a made thing or a small one, in the hand of all the rest. `place` (vertex) moves `p` and `n` and sets `w`, where it is in the world; `look`
 * (fragment) may change `lit`, `through` (how much light comes through it), `glow` (its own light) and `a`. `mirror` the level of the water it's seen in.
 */
export function painted({ U, keep }, { head = '', place = 'w = modelMatrix * vec4(p, 1.0); n = mat3(modelMatrix) * n;', look = '', uniforms = {}, mirror = null, over = false, shade = [0.72, 0.68, 0.84] }) {
    const material = keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        ...(mirror === null && !over ? {} : OVER), ...(mirror === null ? {} : { depthTest: false }),
        defines: mirror === null ? {} : { MIRROR: 1 },
        uniforms: { ...U, uIn: { value: 1 }, ...uniforms, ...(mirror === null ? {} : { uLevel: { value: mirror } }) },
        vertexShader: /* glsl */ `
${PAINT}
${BENT}
#ifdef MIRROR
uniform float uLevel;
#endif
attribute vec3 aColor; varying vec3 vWorld, vNormal, vColor, vAt; varying float vDist;
${head}
void main() {
    vec3 p = position, n = normal; vColor = aColor; vAt = position; vec4 w = vec4(p, 1.0);
    ${place}
    #ifdef MIRROR
    ${RIPPLED}
    #endif
    vWorld = w.xyz; vNormal = n; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * bent(mv);
}`,
        fragmentShader: /* glsl */ `
varying vec3 vWorld, vNormal, vColor, vAt; varying float vDist; uniform vec3 uRim; uniform float uIn;
${PAINT}
${HAND}
#ifdef MIRROR
${LAND}
${IMAGE}
#endif
${head.replace(/attribute[^;]*;/g, '')}
void main() {
    ${WASHED}
    vec3 n = normalize(vNormal), v = normalize(cameraPosition - vWorld); if (dot(n, v) < 0.0) n = -n;
    float seen = 1.0;
    #ifdef MIRROR
    seen = imageAt(vWorld) * 0.62; if (seen < 0.02) discard;
    #endif
    vec4 m = nz(vAt.xy * 0.19 + vAt.z * 0.13), f = nz(vAt.zy * 0.7 + vAt.x * 0.41);
    vec3 lit = vColor, glow = vec3(0.0); float through = 0.0, a = 1.0;
    ${look}
    float tone = smoothstep(-0.12, 0.62, dot(n, uLight) + (m.r - 0.5) * 0.3);
    tone = max(tone, through * 0.5);
    vec3 c = laidOn(lit, lit * vec3(${shade.join(', ')}), tone, m.g * 0.6 + f.r * 0.4, smoothstep(0.55, 0.75, m.b));
    c = touched(c, tone, vec4(m.r, f.g, f.b, m.a));
    c += lit * uLightColor * through * pow(max(dot(-v, uLight), 0.0), 2.0) * 0.4;
    c = pooled(c, 0.55 * smoothstep(0.42, 0.14, abs(dot(n, v))) * (1.0 - uNight));
    c += uRim * pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.45 + lit * vec3(0.1, 0.12, 0.18) * uNight + glow;
    #ifdef MIRROR
    c *= 0.88;
    #endif
    gl_FragColor = vec4(inAir(c, vWorld, vDist * (1.0 - 0.4 * clamp(glow.r, 0.0, 1.0))), a * seen);
}`,
    }));
    return mirror === null ? material : readsLand(material, U);
}

/** `x`, brought in till a thing `wide` to either side of it is whole in the picture. */
const looked = new THREE.Vector3();
export function wholeIn(camera, x, y, z, wide) {
    if (!camera.projectionMatrix) return x;
    looked.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    const half = Math.max(0, -looked.z / camera.projectionMatrix.elements[0] - wide);
    return x + clamp(looked.x, -half, half) - looked.x;
}

const RINGS = 0.125; // how far right of the middle of a phone's picture the rings reach, as a slope, on its side as well as upright
/**
 * `x` moved so that what's there, `wide` to either side, has the picture's right to itself: clear of the rings and the plane, which on a phone leave no room
 * between them and the notes, and `whole` in the picture where there's room for both.
 */
export function besideRings(camera, plane, x, y, z, wide, whole = true) {
    if (!camera.projectionMatrix || !plane) return x;
    looked.copy(plane).applyMatrix4(camera.matrixWorldInverse);
    const inner = Math.max(RINGS, (looked.x + 1.4) / -looked.z);
    looked.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    const least = -looked.z * inner + wide;
    return x + Math.max(least, whole ? Math.min(looked.x, -looked.z / camera.projectionMatrix.elements[0] - wide) : looked.x) - looked.x;
}

/** Where that room is, for what goes about in it: the x at `y` and `z` that's `k` of the way over it, 0 beside the rings to 1 at the picture's edge. */
export function inTheClear(camera, x, y, z, k) {
    if (!camera.projectionMatrix) return x + mix(2, 6, k);
    looked.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    return x + mix(RINGS, 1 / camera.projectionMatrix.elements[0], k) * Math.max(17, -looked.z) - looked.x; // what's as near as you are is further out, and goes by your shoulder
}

/**
 * How far something `off` to the right of the way, its own half `half`, is out of a phone's picture, `far` in front of the eye. The picture's moved left for the staff
 * (flight-frame.js), so there's little room at that side of the way, and more at the other.
 */
export const outside = (far, off, half) => Math.max(0, -0.15 * far + half - off, off + half - 0.38 * far);

/** Where the eye is at beat `b`, and how far round it's turned (kite-watercolor.js, cameraFollow), before there's a camera to ask. */
export function eyeAt({ lay, high, BEAT }, b) {
    const x = lay.path(b) * 0.85 + lay.path(b + 3) * 0.15;
    return { x, y: high * 0.5 + 3, z: -b * BEAT + 12, turn: (lay.path(b + 4) - x) / 54 };
}

/** The place at `x` and `y` of the picture, each -1 to 1, `deep` in front of the eye. */
export function inPicture(camera, x, y, deep, out) {
    out.set(x, y, 0.5).applyMatrix4(camera.projectionMatrixInverse);
    return out.multiplyScalar(deep / -out.z).applyMatrix4(camera.matrixWorld);
}

/**
 * How much of something with legs there is at `at`, in an upright picture: all of it till its feet come near the picture's foot, then none, before the edge could cut it or the plane's tail
 * lie over it. What's nearer is only grass, flowers and water.
 */
export function standing(camera, { x, y, z }) {
    FEET.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    if (FEET.z > -1) return 0;
    return ease((FEET.applyMatrix4(camera.projectionMatrix).y + 0.68) / 0.22);
}
const FEET = new THREE.Vector3();

/** A mesh that's never culled, added to the scene. */
export function put(scene, geometry, material, order = -3.5) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
}

/** How far to either side is in the picture, `far` units from the eye: a phone's is narrow. */
export const halfWide = (phone, far) => far * (phone ? 0.267 : 0.79);

/**
 * The best place for a guest: `tries` of the dice over `from` to `to` beats and `near` to `far` units beside the way, each scored by `judge(x, b, side)`
 * (null: not there); where there's none, `wider` says where to look then. Every try draws the same three numbers, so a phone and a desk look at the same places.
 */
export function placeFor(on, { wider = null, ...look }) {
    return best(on, look) ?? (wider && best(on, { ...look, ...wider }));
}
function best({ roll, lay, clear }, { from, to, near, far, side = 0, tries = 160, room = 1.5, judge }) {
    let found = null;
    for (let k = 0; k < tries; k++) {
        const b = from + (to - from) * roll();
        const s = roll() < 0.5 ? -1 : 1;
        const x = lay.path(b) + (side || s) * (near + (far - near) * roll());
        if (clear(x, b, room) || lay.stone(x, b, room)) continue;
        const score = judge(x, b, side || s);
        if (score !== null && (!found || score > found.score)) found = { x, b, side: side || s, score };
    }
    return found;
}

export const levelAt = (lay, x, b, BEAT) => canStand(lay, x, b, BEAT);

/** Open water all round it: how far it is to the bank, the least of five looks, `r` units out. */
export const waterRound = (lay, x, b, r, BEAT) => -Math.max(...[[0, 0], [r, 0], [-r, 0], [0, r / BEAT], [0, -r / BEAT]].map(([dx, db]) => lay.shore(x + dx, b + db)));

/** The singer's own plane, found by its place: whatever rides on it is turned with it. The plane is another's to move: this only looks. */
export function planeIn(scene) {
    let mesh = null;
    return (plane) => (mesh ??= scene.children.find((thing) => thing.isMesh && thing.position === plane) ?? null);
}

export { clamp, ease, keeper, mix, outOfWords, pigment };
