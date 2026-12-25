// A song's own landmark, far off in the land it's flown through (Hillel, 2026-12-24; a trial with Amazing Grace's church alone): cut from the song's own watercolor
// and stood on a rise away to one side, where it's in sight for a good while before it goes by: about as tall as a ring when it's first made out. It's only ever a part
// of the land: the hills in front of it hide it, the air lies over it, the hour's light falls on it as on them, and it dims with them. One flat picture of 11 KB,
// sent for once the flight is being drawn, so nothing waits for it; without it the land is as it always was.
//
//   const place = rise({ lay, course, aspect, BEAT, clear })    where it stands, `{ x, beat, y, glade }`, or null; `glade`, the places `[x, beat, r]` no tree may stand in,
//                                               so it's seen. Pure, unit-tested (tests/flight-landmark.test.js)
//   landmark(scene, U, { song, place, BEAT, keep })             null for a song that has none

import * as THREE from 'three';
import { OVER, PAINT } from './paint.js';

const LANDMARKS = { 'amazing-grace': { name: 'church', wide: 162 / 512 } }; // web/icons/fly/landmarks, and how wide it is for its height
export const hasLandmark = (song) => Object.hasOwn(LANDMARKS, song?.id ?? '');
const TALL = 17; // units
const VIEWS = [17, 23, 30, 38, 47, 57]; // beats before it, from which it's looked for
const ALONG = [0.12, 0.24, 0.36, 0.47, 0.57, 0.66, 0.74, 0.82, 0.89, 0.95]; // the places on the way to it where the land's looked at
const EYE = 7; // about how high over the ground it's seen from
const AIR = 0.3; // how much of the horizon's color is over it at the least
const LAST = [34, 58]; // units: as near as this it's gone, for it's flat

/** Where it's longest in sight and stands well: on the way's right for choice, clear of its middle, with no hill before more than its foot. */
export function rise({ lay, course, aspect, BEAT, clear }) {
    const wide = Math.tan(((aspect < 1 ? 54 : 40) * Math.PI) / 360) * aspect; // half the picture, as a slope
    const at = (beat) => ({ x: lay.path(beat), y: lay.now(beat).floor + EYE });
    const all = [];
    for (let beat = 22; beat < course.beats * 0.86; beat += 2.3) {
        for (const side of [1, -1]) for (const off of aspect < 1 ? [11, 14, 17, 21, 26, 32] : [19, 24, 30, 37, 45, 55]) {
            const x = lay.path(beat) + side * off;
            if (clear(x, beat, 5) || lay.shore(x, beat) < 3 || lay.stone(x, beat, 6) || lay.rises(x, beat, 10)) continue;
            const y = Math.min(lay.height(x, beat), lay.height(x - 2, beat), lay.height(x + 2, beat));
            const eyes = [];
            for (const before of VIEWS) {
                if (beat - before < 2) continue;
                const eye = at(beat - before);
                const across = (x - eye.x) / (before * BEAT) / wide;
                if (Math.abs(across) < 0.26 || Math.abs(across) > 0.9) continue; // clear of the rings, and in the picture
                const top = y + 0.35 * TALL; // from here up it has to be in sight
                const hidden = ALONG.some((k) => lay.height(eye.x + (x - eye.x) * k, beat - before * (1 - k)) > eye.y + (top - eye.y) * k);
                if (!hidden) eyes.push({ ...eye, z: -(beat - before) * BEAT });
            }
            const evening = 1 - Math.min(1, Math.abs(beat / course.beats - 0.62) / 0.3); // the low sun's hour becomes it
            if (eyes.length > 1) all.push({ x, beat, y, eyes, more: (side > 0 ? 0.6 : 0) + Math.min(1, Math.max(0, (y - lay.now(beat).floor) / 9)) * 0.8 + 0.7 * evening });
        }
    }
    const best = all.reduce((most, spot) => (spot.eyes.length + spot.more > (most ? most.eyes.length + most.more : 0) ? spot : most), null);
    if (!best) return null;
    // The way it's seen by, open to it for the last of it: the trees leave a glade there.
    const glade = best.eyes.flatMap((eye) => [0.45, 0.55, 0.65, 0.74, 0.82, 0.89, 0.95].map((k) => [eye.x + (best.x - eye.x) * k, -(eye.z + (-best.beat * BEAT - eye.z) * k) / BEAT, 3]));
    return { x: best.x, beat: best.beat, y: best.y, glade };
}

export function landmark(scene, U, { song, place, BEAT, keep }) {
    if (!place) return null;
    const its = LANDMARKS[song.id];
    const uniforms = { ...U, uCut: { value: null }, uThere: { value: 0 } };
    const card = keep(new THREE.PlaneGeometry(TALL * its.wide, TALL));
    card.translate(place.x, place.y - 0.4 + TALL / 2, -place.beat * BEAT);
    const mesh = new THREE.Mesh(card, keep(new THREE.ShaderMaterial({
        ...OVER,
        uniforms,
        vertexShader: /* glsl */ `
varying vec2 vUv; varying vec3 vAt;
void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D uCut; uniform float uThere; varying vec2 vUv; varying vec3 vAt;
${PAINT}
void main() {
    vec4 cut = texture2D(uCut, vUv);
    float dist = distance(vAt, cameraPosition);
    float foot = smoothstep(0.0, 0.16, vUv.y + (nz(vUv * vec2(0.09, 0.2)).g - 0.5) * 0.12);
    vec3 c = cut.rgb * mix(uFill, uLightColor, 0.62);
    c = mix(c, airAt(vAt.xz - cameraPosition.xz), ${AIR.toFixed(2)});
    gl_FragColor = vec4(inAir(c, vAt, dist * 0.6), cut.a * foot * uThere * smoothstep(${LAST[0].toFixed(1)}, ${LAST[1].toFixed(1)}, dist));
}`,
    })));
    mesh.renderOrder = -3.9; // over the mountains, under everything that flies; the land in front of it hides it
    mesh.visible = false;
    scene.add(mesh);
    let cut = null;
    return {
        update(beat, dt) {
            if (cut === null) {
                cut = false;
                const picture = new Image();
                picture.src = `/icons/fly/landmarks/${its.name}.webp`;
                picture.decode().then(() => {
                    cut = keep(new THREE.Texture(picture));
                    cut.generateMipmaps = true;
                    cut.minFilter = THREE.LinearMipmapLinearFilter;
                    cut.needsUpdate = true;
                    uniforms.uCut.value = cut;
                }, () => console.info('The landmark did not load: the land is without it'));
            }
            mesh.visible = !!cut && beat > place.beat - 80 && beat < place.beat;
            if (mesh.visible) uniforms.uThere.value = Math.min(1, uniforms.uThere.value + dt / 1.5);
        },
    };
}
