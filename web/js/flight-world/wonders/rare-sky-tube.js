// The Light Tube, drawn (docs/fly-other-worlds-plan.md; where and when it is: ../tube-way.js): curtains of the northern lights hung all round the way, in their own inks (../northern.js), so a passage of a night
// flight is flown inside them. It's one long sheet that lies where it lies, made before the song: nothing of it turns, and only the paint on it breathes. It goes out from the
// way like a horn before it reaches the plane, so the eye that follows is never in its wall. Violet is a ring's and gold is caught: neither is in it. Where a ring to come, the plane or its tail is, the light
// stands back and the night behind is a little deeper, so they're as clear as over any land.
//
//   const act = tube(kit)      as every moment is drawn (index.js): the lights, and on some of its flights a ringed world by them, painted in the sky off to the side of the notes
//
// A device that can't keep up (the scene's third tier on, `uPlain`) flies on under the stars: it never begins there, and if that comes while it's round you it opens early.

import * as THREE from 'three';
import { frameOf } from '../../flight-frame.js';
import { pathX } from '../../kite-game.js';
import { INKS, inksOf } from '../northern.js';
import { OVER, PAINT } from '../paint.js';
import { LENS } from '../passes.js';
import { AHEAD, heightsAlong, OPENS } from '../tube-way.js';
import { ringedPage } from './rare-sky-deep.js';
import { worldsOf } from '../worlds.js';

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const RADIUS = [4, 5.6]; // world units, on a tall screen and a wide one: twice a ring and more, so the next two hang well inside it
const [ROUND, EVERY] = [64, 0.5]; // how many sides it has, and beats from one row to the next

function lightTube(scene, U, { way, course, keep, still = false, aspect, inks, BEAT }) {
    const heightAt = heightsAlong(course, still);
    const [first, last] = [way.from - 2, way.gone + AHEAD];
    const rows = Math.ceil((last - first) / EVERY) + 1;
    const [place, on, index] = [[], [], []];
    for (let j = 0; j < rows; j++) {
        const beat = last + ((first - last) * j) / (rows - 1); // the farthest first, so the near is painted over it
        const y = heightAt(beat);
        for (let i = 0; i <= ROUND; i++) {
            place.push(pathX(beat), y, -beat * BEAT);
            on.push(i / ROUND, beat);
            if (i === ROUND || j === rows - 1) continue;
            const [a, b] = [j * (ROUND + 1) + i, (j + 1) * (ROUND + 1) + i];
            index.push(a, b, a + 1, b, b + 1, a + 1); // seen from inside only
        }
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
    geometry.setAttribute('on', new THREE.Float32BufferAttribute(on, 2));
    geometry.setIndex(index);
    const uniforms = { ...U, uInks: inksOf(inks), uWay: { value: new THREE.Vector3(0, 0, frameOf(course).middle + LENS.up) } }; // how far it has come down, how far it has opened, and the eye's own height at rest
    const material = keep(new THREE.ShaderMaterial({
        ...OVER,
        depthTest: false, // light on the air, over all the land: against the ground just before the plane it ended in a hard line. What's to be before it is painted later
        uniforms,
        vertexShader: /* glsl */ `
attribute vec2 on; uniform vec3 uPlane, uWay;
varying vec2 vOn; varying vec3 vWorld; varying float vAhead;
void main() {
    vOn = on;
    vAhead = uPlane.z - position.z;
    float a = (on.x - 0.25) * 6.28318530718, s = on.y;
    float r = ${RADIUS[aspect < 1 ? 0 : 1].toFixed(1)} * (1.0 + ${still ? '0.0' : '2.4 * (1.0 - uWay.x) + uWay.y * (1.2 + 0.1 * max(0.0, vAhead))'}) + 0.4 * max(0.0, 3.0 - vAhead);
    // It hangs in folds, and each keeps its own side: they swell and draw in along the way, and never go round it.
    ${still ? '' : 'r *= 1.0 + 0.13 * sin(3.0 * a + 0.6) * sin(s * 0.5) + 0.1 * sin(2.0 * a + 1.0) * sin(s * 0.83 + 1.7) + 0.04 * sin(7.0 * a) * sin(s * 1.3);'}
    vec3 p = position;
    p.y = mix(p.y${still ? '' : ' + 7.0 * (1.0 - uWay.x)'}, uWay.z, 0.7 * (1.0 - smoothstep(-6.0, 8.0, vAhead)));
    p.xy += vec2(cos(a), sin(a)) * r;
    vWorld = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
        fragmentShader: /* glsl */ `
varying vec2 vOn; varying vec3 vWorld; varying float vAhead;
uniform vec3 uInks[5], uWay; uniform vec4 uSeen[4], uBeside[4];
${PAINT}
// How much of the light is left where the plane, its tail or a ring to come is seen through it.
float leftHere() {
    float left = 1.0;
    for (int i = 0; i < 4; i++) {
        vec4 one = uSeen[i];
        if (one.w <= 0.0) continue;
        float k = (cameraPosition.z - one.z) / max(0.01, cameraPosition.z - vWorld.z);
        vec2 off = cameraPosition.xy + (vWorld.xy - cameraPosition.xy) * k - one.xy;
        left *= smoothstep(one.w * 0.8, one.w * 1.6, length(off));
        // Its tail and the bracelets on it hang under it: a narrower place, and never quite dark, or it was a slab from the plane to the picture's foot.
        if (i == 0) left *= mix(1.0, smoothstep(0.3, 1.35, length(vec2(off.x, off.y - clamp(off.y, -2.6 * one.w, 0.0))) / one.w), 0.72 * smoothstep(-3.4, -1.6, off.y / one.w));
    }
    for (int i = 0; i < 4; i++) {
        vec4 one = uBeside[i];
        if (one.w <= 0.0) break;
        float k = (cameraPosition.z - one.z) / max(0.01, cameraPosition.z - vWorld.z);
        left *= smoothstep(one.w * 0.8, one.w * 1.6, length(cameraPosition.xy + (vWorld.xy - cameraPosition.xy) * k - one.xy));
    }
    return left;
}
void main() {
    float s = vOn.y, a = vOn.x, t = uStill > 0.5 ? 3.0 : uTime * 0.5;
    vec4 wet = nz(vec2(a * 2.0, s * 0.07));
    float there = smoothstep(-2.0, 4.0, vAhead) * (1.0 - smoothstep(${(AHEAD * BEAT * 0.5).toFixed(1)}, ${(AHEAD * BEAT * 0.94).toFixed(1)}, vAhead + (wet.g - 0.5) * 12.0)) * uWay.x * (1.0 - uWay.y);
    if (there < 0.004) discard;
    float left = leftHere();
    vec3 c = vec3(0.0); float sum = 0.0, fine = log2(max(1.0, fwidth(s) * 107.0));
    for (int i = 0; i < 5; i++) {
        float k = float(i);
        // A curtain: sharp and rosy at its hem, and drawn off in rays to one side of it.
        float at = k * 0.2 + 0.042 * sin(s * 0.42 + k * 1.9) + 0.02 * sin(s * 1.05 + k * 3.7) + 0.012 * sin(t * 0.33 + k * 2.3) + (wet.r - 0.5) * 0.02;
        float f = fract((a - at) * (mod(k, 2.0) < 0.5 ? 1.0 : -1.0));
        if (f > 0.6) continue; // nothing of it's left out there, and most of what this costs is here
        vec4 rays = textureLod(uNoise, vec2(s * 0.42 + k * 0.37, 0.31 + k * 0.13 + t * 0.012), fine);
        float ray = smoothstep(0.3, 0.7, rays.r * 0.55 + rays.g * 0.45);
        float tall = 0.06 + 0.16 * ray, q = f / tall * 0.45;
        float w = smoothstep(0.0, 0.014, f) * exp(-f / tall) * (0.35 + 0.95 * ray) * (1.0 - smoothstep(0.36, 0.6, f));
        vec3 ink = mix(uInks[0], uInks[1], smoothstep(0.02, 0.11, q));
        ink = mix(ink, uInks[2], smoothstep(0.12, 0.36, q));
        ink = mix(ink, uInks[3], smoothstep(0.34, 0.8, q));
        c += ink * w; sum += w;
    }
    // Under them the night's own blue, thin; and all of it drawn out along the way, as a brush is.
    c = (c + uInks[3] * vec3(0.5, 0.7, 0.9) * 0.34) / (sum + 0.34);
    float drawn = nz(vec2(a * 9.0, s * 0.045)).r * 0.6 + nz(vec2(a * 23.0, s * 0.09)).g * 0.4;
    float deep = (sum + 0.34) * (0.55 + 0.9 * drawn) * (0.8 + 0.4 * wet.b);
    float cover = (1.0 - exp(-deep * mix(1.7, 0.8, smoothstep(6.0, 40.0, vAhead)))) * there;
    ${still ? '' : `// Stars gone by, drawn out along it.
    vec2 cell = vec2(a * 46.0, s * 1.1), id = floor(cell);
    vec2 in1 = fract(cell) - vec2(0.3 + 0.4 * hash1(id + 5.1), 0.5);
    float star = step(0.86, hash1(id + 0.37)) * exp(-in1.x * in1.x * 60.0) * smoothstep(0.42, 0.1, abs(in1.y)) * there;
    c = mix(c, vec3(1.0, 0.98, 0.92), star * 0.9); cover = max(cover, star * 0.85);`}
    float dark = 0.15 * (1.0 - left) * there; // and there the night is a little deeper
    c = mix(uTop * 0.75, c, cover * left / max(cover * left + dark, 0.001));
    cover = cover * left + dark;
    if (cover < 0.004) discard;
    gl_FragColor = vec4(c, min(cover, 0.94));
}`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 3.5; // over the land and its weather, under the clouds you pass, the rings and the plane
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    let spared = 0; // how far it has opened early
    return {
        mesh,
        update({ beat, dt }) {
            const there = beat > way.from && beat < way.gone;
            if (U.uPlain.value > 0.5) spared = still || !mesh.visible ? 1 : Math.min(1, spared + dt / OPENS);
            else if (!there) spared = 0;
            mesh.visible = there && spared < 1;
            uniforms.uWay.value.set(way.closed(beat), Math.max(way.open(beat), spared), uniforms.uWay.value.z);
        },
    };
}

const SIZE = [0.5, 0.56]; // of the great one that's a moment of its own (rare-sky-deep.js), on a tall screen and a wide one

/** A world with rings, small and pale, in the sky by it. `page`: the painting (rare-sky-deep.js, `ringedPage`), washed once. Its place is the clearest of a few in the picture: never where the notes go, nor behind the song's own place (`far`, `{ high, az, wide }`: scenery.js, as near as it comes). */
function planetBy(U, { page, way, course, side, far = null, BEAT }) {
    const heightAt = heightsAlong(course);
    const [look, spot] = [new THREE.Vector3(), new THREE.Vector3()];
    let place = null;
    function placed(camera, beat) {
        const tall = camera.aspect < 1;
        const wide = tall ? 0.075 : 0.085; // what mustn't be covered of it, all round, as a slope
        let best = null;
        for (let az = -0.5; az <= 0.5; az += tall ? 0.03 : 0.05) for (let up = 0.14; up <= 0.46; up += 0.03) {
            look.set(Math.sin(az), up, -Math.cos(az)).multiplyScalar(500);
            spot.copy(look).add(camera.position).project(camera);
            if (Math.abs(spot.x) > (tall ? 0.6 : 0.5) || spot.y > 0.74 || spot.y < 0.3) continue;
            if (far && up < far.high + 0.09 && Math.abs(Math.tan(az) - far.az) < far.wide / 2 + 0.12) continue;
            let room = 1;
            for (let b = beat; b < way.gone + 4; b += 0.5) for (const ahead of [0, 1.5, 3, 5]) {
                const off = U.uPlaneDist.value + ahead * BEAT;
                const eye = pathX(b) * 0.85 + pathX(b + 3) * 0.15;
                room = Math.min(room, Math.hypot((pathX(b + ahead) - eye) / off - Math.tan(az), (heightAt(b + ahead) - camera.position.y) / off - up) - 1.9 / off);
            }
            const worth = Math.min(room, wide * 1.5) - 0.02 * Math.abs(spot.x - 0.2 * side) - 0.02 * Math.abs(spot.y - 0.5);
            if (!best || worth > best.worth) best = { worth, az, up, tall };
        }
        return best;
    }
    return {
        update({ beat, camera }) {
            if (beat > way.from - 8 && !place) place = placed(camera, beat);
            // It's there with the first stars, stays till the night's end, and makes way for the lights of the ending.
            const much = place ? smooth(U.uStars.value * 1.4 - 0.4) * (U.uVeil.value.x ? 1 : 1 - Math.min(1, U.uNorth.value.x * 2)) * (U.uDawn.value > 0 ? 0 : 1) * smooth((beat - way.from + 8) / 6) : 0;
            if (much > 0.004) page.lay(place.az, place.up, 0.66 * much, { flip: side, size: SIZE[place.tall ? 0 : 1] });
            else page.away();
        },
    };
}

export function tube({ scene, U, keep, still, course, BEAT, aspect, tube: way, planet, world, sunset, far, bake }) {
    const lights = lightTube(scene, U, { way, course, keep, still, aspect, inks: INKS[0], BEAT });
    const by = planet && !worldsOf()[world].stars && planetBy(U, { page: ringedPage({ U, keep, bake }, 576, 416), way, course, side: sunset < 0 ? 1 : -1, far: far?.nearest ?? null, BEAT }); // a sky of great stars has no room for it
    if (by) [U.uMoonDisc.value, U.uMoonlit.value] = [0.02, 0]; // never two great lights in one sky
    return {
        things: [lights.mesh], // though it comes and goes by the song's own beats
        run(t, beat, camera, plane, dt) {
            lights.update({ beat, dt });
            if (by) by.update({ beat, camera });
        },
    };
}
