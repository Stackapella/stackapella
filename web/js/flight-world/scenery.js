// The song's own place as the far country of its flight (Hillel, 2026-12-25; docs/design-rules.md, "A song's own place stands on its horizon"): what its page and the opening
// show stands on the horizon from the first note, small, and it's flown toward, so it grows as the land goes by; behind a canyon's walls it's lost, and there again after them.
// It's cut along its own skyline (far-places.js), and its horizon stands on the world's: the land before it hides its foot, the hour's light and the air lie over it as over the
// mountains, and by night it's a shape in the dark, gone before the northern lights and the morning.
// Its picture (16 KB at most) is here before the world is made, so it's on the graphics card with everything else before the song; a flight whose picture is late or missing is without it.
//
//   await sceneryFor(song)                      its picture, or not (wonders/moments.js, `drawingsFor`)
//   placedAt(place, aspect, k)                  how high it stands over the horizon and how far to the side, as slopes, `k` of the way there (0 to 1). Pure
//   const far = scenery(scene, U, { song, aspect, beats, snow, still, keep })      null for a song that has none
//   far.update(beat, dt)

import * as THREE from 'three';
import { farPlace, placeOf } from './far-places.js';
import { OVER, PAINT } from './paint.js';

const FAR = 600; // units: nearer than the mountains, further than any land
const COMES = 2.5; // seconds to be washed in
const NEAREST = 0.62; // of the song: it's as near as it comes, at the sunset
const GONE = 0.96; // of the song: before the lights and the morning
const LEAVES = 9; // beats to go in
const LONGEST = 1500; // ms the opening waits for it: later than that, this flight's without it
const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

const pictures = new Map();
/** Its picture, here before the world is made (wonders/moments.js, `drawingsFor`), so all of it is on the graphics card before the song. */
export async function sceneryFor(song) {
    if (!farPlace(song) || pictures.has(placeOf(song))) return;
    const picture = new Image();
    picture.src = `/icons/fly/far/${placeOf(song)}.webp`;
    const came = picture.decode().then(() => pictures.set(placeOf(song), picture), () => console.info('The painting of the far country did not load: the land is without it'));
    await Promise.race([came, new Promise((resolve) => setTimeout(resolve, LONGEST))]); // a timer for a picture, never audio
}

/** How much of it there is at `beat`, in a song of `beats`: there from before the first note, and gone by degrees with the night. */
export const thereAt = (beat, beats) => 1 - ease((beat - beats * GONE + LEAVES) / LEAVES);

export function placedAt(place, aspect, k) {
    const [far, from, near, to] = place[aspect < 1 ? 'tall' : 'wide'];
    const high = 1 / (1 / far + (1 / near - 1 / far) * clamp(k)); // as a real place grows, flown toward at one speed
    return { high, az: from + ((to - from) * (high - far)) / (near - far) };
}

export function scenery(scene, U, { song, aspect, beats, snow, still, keep }) {
    const its = farPlace(song);
    const picture = pictures.get(placeOf(song));
    if (!its || !picture) return null;
    const texture = keep(new THREE.Texture(picture));
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.needsUpdate = true;
    const uniforms = { ...U, uPlace: { value: texture }, uThere: { value: 0 }, uSize: { value: new THREE.Vector3() } };
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1, 12, 1)), keep(new THREE.ShaderMaterial({
        ...OVER,
        uniforms,
        vertexShader: /* glsl */ `
uniform vec3 uSize; varying vec2 vUv; varying vec3 vWay;
void main() {
    vUv = uv;
    float a = atan(uSize.z + (uv.x - ${its.at.toFixed(3)}) * uSize.x);
    vWay = vec3(sin(a), (uv.y - ${(1 - its.horizon).toFixed(3)}) * uSize.y, -cos(a)) * ${FAR.toFixed(1)};
    gl_Position = projectionMatrix * viewMatrix * vec4(vWay + cameraPosition, 1.0);
}`,
        fragmentShader: /* glsl */ `
uniform sampler2D uPlace; uniform float uThere; varying vec2 vUv; varying vec3 vWay;
${PAINT}
const float AIR = 0.22;
const float SNOW = ${snow && !its.built ? '0.6' : '0.0'}; // a bare hill in a white land is white too
void main() {
    vec4 cut = texture2D(uPlace, vUv);
    if (cut.a < 0.01) discard; // its sky is the flight's own
    float rag = nz(vUv * vec2(0.31, 0.23) + 0.17).r * 0.65 + nz(vUv * 0.9).g * 0.35 - 0.5;
    float a = cut.a * smoothstep(0.0, 0.12, min(vUv.x, 1.0 - vUv.x) + rag * 0.05) * smoothstep(0.0, 0.1, vUv.y + rag * 0.05);
    a *= uThere * uThere * (3.0 - 2.0 * uThere); // all of it alike: in patches, a piece of a spire would hang in the sky
    if (a < 0.004) discard;
    vec3 own = mix(cut.rgb, vec3(0.8, 0.86, 0.97) * (0.6 + 0.6 * dot(cut.rgb, vec3(0.3, 0.59, 0.11))), SNOW);
    vec3 c = own * mix(uFill, uLightColor, 0.62);
    vec3 air = airAt(vWay.xz);
    c = mix(c, air, min(0.86, AIR + 0.34 * exp(-max(vWay.y, 0.0) / 30.0) + 0.36 * uNight)); // by night it's a shape in the dark
    gl_FragColor = vec4(veiled(c, vWay * 0.6 + cameraPosition, 420.0), a);
}`,
    })));
    mesh.renderOrder = -3.95; // over the mountains, under everything that flies; the land's before it
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);

    let there = 0;
    function placed(beat) {
        const { high, az } = placedAt(its, aspect, beat / (beats * NEAREST));
        const tall = high / its.horizon;
        uniforms.uSize.value.set((tall * its.size[0]) / its.size[1], tall, az);
    }
    placed(0);
    return {
        update(beat, dt) {
            const wanted = thereAt(beat, beats);
            there = still ? Math.round(wanted) : there + Math.min(dt / COMES, Math.max(-dt / COMES, wanted - there));
            uniforms.uThere.value = there;
            mesh.visible = there > 0.004;
            if (mesh.visible) placed(beat);
        },
    };
}
