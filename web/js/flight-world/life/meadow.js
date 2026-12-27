// The meadow under the flight (docs/fly-worlds-plan.md): grass and ripe wheat that bow as each gust goes over, and flowers that open when the
// song wakes them, in a wave running out from under the plane. Drawn round the camera only: a patch of cells that steps
// along with it, each always growing the same thing in the same place, so a long song costs no more than a short one.

import * as THREE from 'three';
import { PAINT, pigment } from '../paint.js';
import { LAND } from './landmap.js';
import { LISTEN } from './listen.js';

const PATCH = /* glsl */ `
attribute vec4 aCell; uniform vec4 uBox; uniform vec2 uCentre;
// Where this one grows now: its cell of the patch, stepped along to be the nearest to where the patch is.
vec2 placed(out float seed) {
    vec2 step2 = floor((uCentre - aCell.xy) / uBox.xy + 0.5);
    seed = fract(aCell.z * 13.7 + dot(step2, vec2(0.371, 0.617)));
    return aCell.xy + step2 * uBox.xy + (vec2(hash1(step2 + aCell.zw), hash1(step2.yx + aCell.wz)) - 0.5) * uBox.zw;
}
uniform vec3 uPlane; uniform vec4 uLain[2];
// Nothing grows up through the plane where it waits, nor where it comes down at the last, nor a friend's by it: a little before its tail's edge, and no more.
float clearOf(vec2 p) {
    float k = 1.0 - smoothstep(0.0, 0.3, uShade.w) * (1.0 - smoothstep(1.5, 2.3, distance(p, uPlane.xz)));
    for (int i = 0; i < 2; i++) k *= 1.0 - uLain[i].w * (1.0 - smoothstep(0.74, 1.05, length((p - uLain[i].xy) / max(uLain[i].z, 0.01) + vec2(0.08, 0.14))));
    return k;
}
// How much of itself it shows by where it is in the patch: it grows up out of the ground at the patch's far edge.
float edgeOf(vec2 p) { vec2 e = (p - uCentre) / (uBox.xy * 0.5); return (1.0 - smoothstep(0.8, 0.99, abs(e.x))) * smoothstep(-0.98, -0.72, e.y) * (1.0 - smoothstep(0.96, 0.995, e.y)); }
`;

function patch(count, wide, deep) {
    const across = Math.round(Math.sqrt((count * wide) / deep));
    const down = Math.round(count / across);
    const cells = new Float32Array(across * down * 4);
    let s = 7;
    const next = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647;
    for (let j = 0, k = 0; j < down; j++) for (let i = 0; i < across; i++, k += 4) cells.set([((i + (j % 2) * 0.5) / across) * wide, (j / down) * deep, next(), next()], k);
    // Shuffled, so leaving some out thins it evenly.
    for (let i = across * down - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        for (let c = 0; c < 4; c++) [cells[i * 4 + c], cells[j * 4 + c]] = [cells[j * 4 + c], cells[i * 4 + c]];
    }
    return { cells, n: across * down, box: new THREE.Vector4(wide, deep, (wide / across) * 1.3, (deep / down) * 1.3) };
}

/** `{ update(camera, floor), tier(n) }`. `lush`: how much grass this world has; `fire`: what its flowers are by night. */
export function meadow(scene, U, { pigments, world, phone, still, keep }) {
    const snow = pigments.snow > 0.5;
    const shared = {
        ...U, uCentre: { value: new THREE.Vector2() },
        uGrass: { value: pigment(pigments.lit) }, uGrassShade: { value: pigment(pigments.shade) }, uDry: { value: pigment(pigments.dry) }, uWheat: { value: pigment(pigments.crop[0]) }, uSnow: { value: pigments.snow },
        uFlower: { value: pigments.flower.map(pigment) }, uRow: { value: pigments.row.map(pigment) }, uGold: { value: world === 'harvest' ? 1 : 0 },
    };
    const meshes = [];
    const instanced = (geometry, { cells, n }) => {
        geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 4));
        geometry.instanceCount = n;
        return keep(geometry);
    };

    // Grass and wheat: a tuft of blades, each a curve that bends from its foot.
    {
        const position = [];
        const blade = [];
        const index = [];
        const rows = phone ? [0, 0.55, 1] : [0, 0.4, 0.74, 1];
        const blades = phone ? 5 : 7;
        for (let b = 0; b < blades; b++) {
            const a = b * 2.4;
            const base = position.length / 3;
            const from = b ? 0.09 + (b % 3) * 0.05 : 0;
            rows.forEach((t, r) => {
                for (const e of r === rows.length - 1 ? [0] : [-1, 1]) {
                    position.push(Math.cos(a) * from, t, Math.sin(a) * from);
                    blade.push(e * (1 - t * 0.62), Math.cos(a) * (0.12 + 0.05 * (b % 4)), 0.7 + ((b * 0.37) % 1) * 0.42, (b * 0.618) % 1);
                }
            });
            for (let r = 0; r < rows.length - 2; r++) index.push(base + r * 2, base + r * 2 + 1, base + r * 2 + 2, base + r * 2 + 1, base + r * 2 + 3, base + r * 2 + 2);
            const tip = base + (rows.length - 1) * 2;
            index.push(tip - 2, tip - 1, tip);
        }
        const geometry = new THREE.InstancedBufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
        geometry.setAttribute('aBlade', new THREE.Float32BufferAttribute(blade, 4));
        geometry.setIndex(index);
        const grid = patch(phone ? 1200 : 4200, phone ? 44 : 66, phone ? 46 : 56);
        const material = keep(new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            uniforms: { ...shared, uBox: { value: grid.box } },
            vertexShader: /* glsl */ `
${PAINT}
${LISTEN}
${LAND}
${PATCH}
attribute vec4 aBlade; uniform vec3 uGrass, uGrassShade, uDry, uWheat; uniform float uSnow, uGold;
varying vec3 vWorld, vLit, vShade; varying float vUp, vDist, vTone, vWheat, vPale;
void main() {
    float seed; vec2 p = placed(seed);
    vec4 land = landAt(p);
    float e = 1.4;
    vec3 n = normalize(vec3(landAt(p - vec2(e, 0.0)).r - landAt(p + vec2(e, 0.0)).r, 2.0 * e, landAt(p - vec2(0.0, e)).r - landAt(p + vec2(0.0, e)).r));
    vec4 m = textureLod(uNoise, p * vec2(0.047, 0.039) + 0.3, 0.0);
    vec4 big = textureLod(uNoise, p * 0.011, 0.0);
    // Wheat stands thick and tall in its own fields; meadow grass grows in drifts, longest by the water.
    vec3 field = fieldAt(p);
    float fields = step(land.a, 1.0) * land.a;
    float wheat = step(field.x, 0.27) * step(0.4, fields) * step(1.1, field.y);
    float plowed = step(0.27, field.x) * step(field.x, 0.72) * step(0.4, fields);
    float rows2 = step(1.01, land.a);
    float bank = smoothstep(0.6, 1.6, land.g) * (1.0 - smoothstep(3.0, 8.0, land.g));
    float tall = mix(0.3 + 0.55 * smoothstep(0.35, 0.75, m.g) + 0.4 * bank, 1.25, wheat);
    tall *= step(0.7, land.g) * smoothstep(0.2, 0.32, n.y) * (1.0 - plowed) * (1.0 - rows2);
    float stand = smoothstep(0.44, 0.62, m.g + 0.2 * bank + 0.16 * smoothstep(0.96, 0.75, n.y)); // it stands in masses, open turf between, least of it on a slope or by the water
    stand = max(stand, 0.95 * smoothstep(0.93, 0.8, n.y)); // a bank that faces us is never bare: it fills too much of the picture
    tall *= mix(step(0.5, seed * 0.6 + 0.62 * stand) * (0.8 + 0.5 * stand), 1.0, wheat);
    tall *= mix(1.0, step(0.84, seed) * 0.8, uSnow);
    tall *= clearOf(p);
    float grown = edgeOf(p) * tall * (0.75 + 0.5 * seed);
    float t = position.y;
    float g = uStill > 0.5 ? 0.3 : gustAt(p);
    // It bows with the gust, springs back past upright and shivers, each blade a moment after its neighbor.
    float bow = 0.16 + 0.85 * g * g + (uStill > 0.5 ? 0.0 : (0.05 + 0.1 * g) * sin(uTime * 7.0 + aBlade.w * 6.3 + seed * 20.0 + dot(p, uWind.xy) * 0.9));
    float turn = seed * 6.283;
    vec2 foot = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * position.xz * mix(1.6, 2.6, wheat);
    vec2 lean = (uWind.xy * bow + vec2(cos(turn), sin(turn)) * aBlade.y) * t * t;
    float h = grown * aBlade.z;
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    float ear = wheat * smoothstep(0.5, 0.74, t) * (1.0 - step(0.99, t));
    vec3 w = vec3(p.x + foot.x + lean.x * h, land.r - 0.06 + h * t * (1.0 - 0.36 * bow * t), p.y + foot.y + lean.y * h);
    w += right * aBlade.x * (0.045 + 0.035 * ear + 0.02 * wheat) * step(0.001, h) * (1.0 + 0.012 * distance(cameraPosition.xz, p));
    vUp = t; vTone = toneOf(n, m.r * 0.7 + big.r * 0.3) * barsOver(p, distance(cameraPosition.xz, p)); vTone = max(vTone, 0.9 * goldOver(p)); vWheat = wheat; vPale = smoothstep(0.5, 1.0, g) * t;
    vec3 lit = mix(uGrass, uDry, smoothstep(0.42, 0.72, big.g) * 0.8);
    lit = mix(lit, uDry * vec3(0.86, 0.78, 0.66), uSnow);
    float woke = wokeAt(vec3(p.x, 0.0, p.y));
    lit = mix(lit * vec3(0.93, 0.98, 0.86), lit * vec3(0.88, 1.02, 0.7), woke * 0.7 * (1.0 - uSnow) * (1.0 - uGold));
    vLit = mix(lit, uWheat * mix(vec3(1.0, 1.0, 0.94), vec3(1.03, 0.97, 0.78), 0.3 + 0.5 * woke), wheat);
    vLit = mix(vLit, vec3(dot(vLit, vec3(0.3, 0.5, 0.2))), 0.12 * (1.0 - uSnow)) * mix(vec3(0.94, 0.965, 0.95), vec3(1.0), uSnow) * (0.86 + 0.26 * fract(seed * 31.0)); // as the ground is, no two alike
    vShade = mix(uGrassShade, uWheat * vec3(0.8, 0.72, 0.62), wheat);
    vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
    if (grown < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
            fragmentShader: /* glsl */ `
varying vec3 vWorld, vLit, vShade; varying float vUp, vDist, vTone, vWheat, vPale;
${PAINT}
void main() {
    // Dark at the foot, light at the tip, the light of the ground it stands on.
    // In the shade its tips still have a little of the sky, or it would be lost on ground of its own color.
    float tips = (0.42 + 0.4 * uDusk) * smoothstep(0.35 - 0.15 * uDusk, 1.0, vUp) * (1.0 - 0.7 * uNight); // and in the evening the low sun, which passes over the ground, catches them
    vec3 c = washOf(vLit * (0.9 + 0.24 * vUp), vShade, clamp(max(vTone * (0.52 + 0.55 * vUp), tips), 0.0, 1.0));
    c = mix(c, c * 1.12 + uLightColor * 0.05, vPale);
    c += uGlow * uDusk * (1.0 - uNight) * pow(vUp, 3.0) * 0.16 * pow(max(dot(normalize(vWorld - cameraPosition), uLight), 0.0), 2.0);
    gl_FragColor = vec4(inAir(ripe(c), vWorld, vDist), 1.0);
}`,
        }));
        const mesh = new THREE.Mesh(instanced(geometry, grid), material);
        mesh.renderOrder = -4;
        meshes.push(mesh);
        shared.uGrassBox = grid.box;
    }

    // The flowers: buds in the grass till the song comes, then open.
    {
        const card = keep(new THREE.PlaneGeometry(1, 1));
        const geometry = new THREE.InstancedBufferGeometry();
        geometry.setAttribute('position', card.attributes.position);
        geometry.setAttribute('uv', card.attributes.uv);
        geometry.setIndex(card.index);
        const grid = patch(phone ? 2600 : 7000, phone ? 48 : 74, phone ? 56 : 70);
        const material = keep(new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            uniforms: { ...shared, uBox: { value: grid.box } },
            vertexShader: /* glsl */ `
${PAINT}
${LISTEN}
${LAND}
${PATCH}
uniform vec3 uFlower[3]; uniform vec3 uRow[2]; uniform float uSnow, uGold; varying vec2 vUv; varying vec3 vPetal, vWorld; varying float vOpen, vDist, vTone, vKind, vFront, vSeed;
void main() {
    float seed; vec2 p = placed(seed);
    vec4 land = landAt(p);
    vec4 m = textureLod(uNoise, p * vec2(0.047, 0.039) + 0.3, 0.0);
    vec4 big = textureLod(uNoise, p * 0.011, 0.0);
    vec3 at = vec3(p.x, land.r, p.y);
    float woke = wokeAt(at);
    vFront = frontAt(at);
    // They come in drifts, a color to each, thick along the water and in the meadows, thin along a field's edge, none in the corn.
    vec3 field = fieldAt(p);
    float fields = step(land.a, 1.0) * land.a;
    float edge = 1.0 - smoothstep(1.2, 3.2, field.y);
    float much = max(land.b, 0.42) * mix(1.0, max(edge, step(0.72, field.x)), step(0.4, fields)) * (1.0 - step(1.01, land.a));
    float bank = smoothstep(1.0, 2.2, land.g) * (1.0 - smoothstep(4.0, 10.0, land.g));
    float drift = smoothstep(0.44, 0.66, big.g * 0.4 + m.g * 0.6 + 0.12 * bank + 0.13 * uDawn) * much; // the last morning has the most of them
    float faces = smoothstep(0.35, 0.8, abs(landAt(p + vec2(1.5, 0.0)).r - land.r)); // how much of a bank it is: there they stand thin, a few and never none
    float here = step(seed, (max(drift * mix(0.95, 0.35, faces), 0.11 * faces) + 0.06 * much) * (1.0 - 0.55 * uSnow)) * step(0.9, land.g);
    float open = smoothstep(seed * 0.55, seed * 0.55 + 0.4, woke);
    vOpen = open;
    // It opens past its size and settles, as a thing does that has been waiting.
    float size = mix(0.13, 0.24 + 0.42 * pow(fract(seed * 7.3), 1.7), open) * (1.0 + 0.8 * sin(3.14159 * open)) * (1.0 + 0.4 * uDawn) * here * edgeOf(p) * clearOf(p);
    size *= 1.0 + 0.006 * distance(cameraPosition.xz, p);
    float g = uStill > 0.5 ? 0.3 : gustAt(p);
    float stem = mix(0.3, 0.62, open) * (0.7 + 0.6 * fract(seed * 3.1));
    float sway = 0.12 + 0.6 * g * g + (uStill > 0.5 ? 0.0 : 0.08 * sin(uTime * 5.0 + seed * 40.0));
    at += vec3(uWind.x * sway * stem, stem * (1.0 - 0.2 * sway), uWind.y * sway * stem);
    float pick = textureLod(uNoise, p * 0.019 + 0.6, 0.0).r + (fract(seed * 11.0) - 0.5) * 0.3;
    vPetal = pick < 0.5 ? uFlower[0] : (pick < 0.76 ? uFlower[1] : uFlower[2]);
    vKind = pick < 0.5 ? 0.0 : (pick < 0.76 ? 1.0 : 2.0);
    vPetal = mix(vPetal, vPetal * vec3(1.02, 0.86, 0.9), fract(seed * 5.7) * 0.5);
    vTone = smoothstep(0.35, 0.6, big.r * 0.5 + m.r * 0.5 + 0.12);
    vSeed = seed;
    // Its face looks up and toward us, nodding.
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    vec3 up = normalize(vec3(-right.z * 0.75, 0.75, right.x * 0.75) + vec3(uWind.x, 0.0, uWind.y) * sway * 0.4);
    float a = seed * 6.283; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
    q.y *= 0.62 + 0.38 * fract(seed * 17.0); q.x += q.y * (fract(seed * 23.0) - 0.5) * 0.6; // no two turned the same way to us
    vec3 w = at + (right * q.x + up * q.y) * size;
    vUv = position.xy; vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
    if (size < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
            fragmentShader: /* glsl */ `
varying vec2 vUv; varying vec3 vPetal, vWorld; varying float vOpen, vDist, vTone, vKind, vFront, vSeed; uniform float uSnow;
${PAINT}
void main() {
    float r = length(vUv) * 2.0;
    float a = atan(vUv.y, vUv.x);
    vec3 c;
    if (uSnow > 0.5) {
        // In the snow: a glint of frost, six fine points, waking to a sparkle.
        float star = max(abs(cos(a * 3.0)), 0.0);
        float twinkle = uStill > 0.5 ? 0.7 : 0.55 + 0.45 * sin(uTime * 2.2 + vSeed * 50.0);
        float v = (1.0 - r) * (0.25 + 0.75 * pow(star, 18.0));
        if (v < 0.22 / (0.3 + vOpen * twinkle)) discard;
        gl_FragColor = vec4(inAir(mix(vec3(1.0), mix(uGlow, vec3(0.8, 0.9, 1.0), 0.5), 0.35), vWorld, vDist * 0.7), 1.0);
        return;
    }
    // Petals, a touch of the brush each: five, or many fine ones, or a cup.
    float n = vKind < 0.5 ? 9.0 : (vKind < 1.5 ? 5.0 : 4.0);
    float petal = mix(0.62, 0.98, pow(abs(cos(a * n * 0.5)), vKind < 0.5 ? 0.7 : 0.45));
    vec4 wash = nz(vUv * 0.22 + vSeed * 9.0);
    petal *= 0.72 + 0.42 * wash.r;
    if (r > petal) discard;
    c = vPetal * (0.86 + 0.2 * smoothstep(0.1, 0.9, r));
    vec3 heart = vKind < 0.5 ? vec3(0.95, 0.74, 0.3) : (vKind < 1.5 ? vPetal * vec3(0.8, 0.6, 0.42) : vec3(0.36, 0.25, 0.3));
    c = mix(heart, c, smoothstep(0.16, 0.3, r + (wash.g - 0.5) * 0.2));
    c *= mix(vec3(0.76, 0.8, 0.9), vec3(1.0), smoothstep(0.36, 0.5, 0.5 + vUv.y * 0.7 + (wash.g - 0.5) * 0.4)); // its lower petals in their own shade
    c = mix(c, c * (c * 0.5 + 0.42), 0.5 * smoothstep(petal - 0.22, petal, r)); // pigment pooled at its edge
    c = mix(vec3(0.5, 0.62, 0.36), c, 0.25 + 0.75 * vOpen);
    c *= mix(uFill * 1.12, uLightColor, 0.4 + 0.6 * vTone);
    // By night an open flower keeps a little light of its own.
    c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * vec3(0.85, 0.95, 1.2), uNight * 0.45) * (1.0 - 0.22 * uNight);
    c += vPetal * vOpen * uNight * 0.05;
    c += vec3(1.0, 0.94, 0.76) * vFront * 0.5;
    gl_FragColor = vec4(inAir(c, vWorld, vDist), 1.0);
}`,
        }));
        const mesh = new THREE.Mesh(instanced(geometry, grid), material);
        mesh.renderOrder = -4;
        meshes.push(mesh);
        meshes.deep = grid.box.y;
    }
    let share = 1; // how much of it there should be
    let here = 1; // and how much there is
    let under = false; // cloud covers it all
    const sown = () => meshes.forEach((mesh) => {
        mesh.visible = here > 0 && !under;
        mesh.geometry.instanceCount = Math.max(1, Math.round(mesh.userData.all * here));
    });
    for (const mesh of meshes) {
        mesh.userData.all = mesh.geometry.instanceCount;
        mesh.frustumCulled = false;
        scene.add(mesh);
    }
    return {
        /** Whether cloud covers it all, when there's no use drawing it. */
        covered(on) {
            if (on === under) return;
            under = on;
            sown();
        },
        /** 0 all of it, 1 less, 2 none (index.js). `gently`: it thins over a second or so, never in one frame. */
        tier(n, gently = false) {
            share = [1, 0.45, 0][n];
            if (!gently) here = share;
            sown();
        },
        update(camera, floor) {
            if (here !== share) {
                here = Math.abs(share - here) < 0.02 ? share : here + (share - here) * 0.05;
                sown();
            }
            // The patch lies from the picture's foot out: how far off that is depends on how high the camera is over the land. (Any further and the near bank lies bare on a tall screen.)
            const foot = Math.max(3, (camera.position.y - floor) * (camera.aspect < 1 ? 0.8 : 1.4));
            shared.uCentre.value.set(camera.position.x * 0.7, camera.position.z - foot - meshes.deep * 0.5);
        },
    };
}
