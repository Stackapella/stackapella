// Evening Kite's scene (docs/kite-game-plan.md): low-poly hills at dusk, a ring at each melody note, rock arches over
// each phrase's highest note, and the paper kite the singer flies, seen from just behind it. three.js from the CDN
// (index.html's import map, pinned with SRI). It only draws: the rules are kite-game.js's, the clock the view's.
// Kites, hills and sky only, never a person (docs/design-rules.md).

import * as THREE from 'three';
import { ringBeat, TOLERANCE } from './kite-game.js';

export const BEAT = 3.5; // world units a beat, forward
export const UNIT = 0.7; // world units a semitone, up
const SKY = 0x3b2b4f; // the fog's colour: the dusk at the horizon, under the page's gradient
const RING = 0xffd27a;
const THROUGH = 0x8ff0c4;
const GLOW = 0xffe48a;

/** A repeatable bump between -1 and 1 for the hills' shape (no randomness: the same hills every flight). */
function bump(x, z) {
    const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
}

/**
 * The scene for `course`, drawn on `canvas`. Returns `{ update(state, beat, dt), finish(state), render(), resize(),
 * dispose() }`. `phone` keeps the pixel ratio and antialiasing down; `still` (reduced motion) cuts instead of gliding and
 * keeps the kite from swaying.
 */
export function kiteScene(canvas, course, { phone = false, still = false } = {}) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(SKY, 25, 120);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
    scene.add(new THREE.HemisphereLight(0xffc89a, 0x2a2040, 1.6));
    const sun = new THREE.DirectionalLight(0xffa860, 1.4);
    sun.position.set(-10, 12, -60);
    scene.add(sun);

    const yOf = (midi) => (midi - course.low) * UNIT;
    const zOf = (beat) => -beat * BEAT;
    const disposables = [];
    const keep = (thing) => {
        disposables.push(thing);
        return thing;
    };

    // The melody's height along the way, smoothed: the ridge the hills follow under the kite.
    const melodyAt = (beat) => {
        let sum = 0;
        let weight = 0;
        for (const note of course.notes) {
            const d = Math.abs(note.beat + note.length / 2 - beat);
            const w = Math.exp(-(d * d) / 18);
            sum += w * note.midi;
            weight += w;
        }
        return weight ? sum / weight : course.low;
    };
    const ground = (x, beat) => {
        const ridge = yOf(melodyAt(beat)) - 4.5;
        const side = Math.abs(x);
        return ridge + Math.max(0, side - 4) ** 1.25 * 0.22 + bump(Math.round(x), Math.round(beat * 2)) * 0.45 - 1.5;
    };

    // The hills: one low-poly sheet, flat shaded, coloured by height.
    const from = -12;
    const to = course.beats + 40;
    const width = 120;
    const sheet = keep(new THREE.PlaneGeometry(width, (to - from) * BEAT, 40, Math.round((to - from) * 1.2)));
    sheet.rotateX(-Math.PI / 2);
    const position = sheet.attributes.position;
    const colours = [];
    const low = new THREE.Color(0x4f7d68);
    const high = new THREE.Color(0xb08cb8);
    const mix = new THREE.Color();
    const middle = ((from + to) / 2) * BEAT;
    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const z = position.getZ(i) - middle;
        const y = ground(x, -z / BEAT);
        position.setXYZ(i, x, y, z);
        mix.copy(low).lerp(high, Math.min(1, Math.max(0, (y + 2) / 14)));
        colours.push(mix.r, mix.g, mix.b);
    }
    sheet.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    sheet.computeVertexNormals();
    scene.add(new THREE.Mesh(sheet, keep(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))));

    // The sun going down ahead, and a few first stars (out of the fog).
    const sunDisc = new THREE.Mesh(keep(new THREE.CircleGeometry(16, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffb36b, fog: false })));
    sunDisc.position.set(-18, 4, zOf(course.beats) - 260);
    scene.add(sunDisc);
    const stars = [];
    for (let i = 0; i < 90; i++) stars.push(bump(i, 1) * 400, 60 + Math.abs(bump(i, 2)) * 140, zOf(course.beats / 2) - 150 + bump(i, 3) * 300);
    const starGeometry = keep(new THREE.BufferGeometry());
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
    scene.add(new THREE.Points(starGeometry, keep(new THREE.PointsMaterial({ color: 0xfff4e0, size: 1.4, sizeAttenuation: false, fog: false }))));

    // A ring at each note.
    const ringGeometry = keep(new THREE.TorusGeometry(TOLERANCE * UNIT + 0.12, 0.06, 6, 28));
    const rings = course.notes.map((note) => {
        const material = keep(new THREE.MeshBasicMaterial({ color: RING, transparent: true, opacity: 0.95 }));
        const mesh = new THREE.Mesh(ringGeometry, material);
        mesh.position.set(0, yOf(note.midi), zOf(ringBeat(note)));
        scene.add(mesh);
        return { mesh, material, shown: 'ahead', pulse: 0 };
    });

    // A rock arch over each phrase's highest note, standing on the hills.
    const rock = keep(new THREE.MeshLambertMaterial({ color: 0x6b5866, flatShading: true }));
    for (const [start, end] of course.phrases) {
        const inside = course.notes.filter((note) => note.beat >= start && note.beat < end);
        if (!inside.length) continue;
        const top = inside.reduce((a, b) => (b.midi > a.midi ? b : a));
        const beat = ringBeat(top);
        const base = ground(0, beat);
        const radius = Math.max(2.5, yOf(top.midi) + 1.6 - base);
        const arch = new THREE.Mesh(keep(new THREE.TorusGeometry(radius, 0.55, 4, 9, Math.PI)), rock);
        arch.position.set(0, base, zOf(beat) - 1.2);
        scene.add(arch);
    }

    // The kite: a paper diamond in two colours over its spars, and a tail of bows.
    const kite = new THREE.Group();
    const paper = keep(new THREE.BufferGeometry());
    const [t, r, b, l, c] = [[0, 0.42, 0], [0.32, 0.06, 0], [0, -0.6, 0], [-0.32, 0.06, 0], [0, 0.06, 0]];
    paper.setAttribute('position', new THREE.Float32BufferAttribute([...t, ...l, ...c, ...t, ...c, ...r, ...l, ...b, ...c, ...c, ...b, ...r], 3));
    const warm = new THREE.Color(0xe9774b);
    const cream = new THREE.Color(0xfff1dc);
    paper.setAttribute('color', new THREE.Float32BufferAttribute([warm, warm, warm, cream, cream, cream, cream, cream, cream, warm, warm, warm].flatMap((x) => [x.r, x.g, x.b]), 3));
    paper.computeVertexNormals();
    kite.add(new THREE.Mesh(paper, keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x3a2010 }))));
    const sparGeometry = keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...t), new THREE.Vector3(...b), new THREE.Vector3(...l), new THREE.Vector3(...r)]));
    kite.add(new THREE.LineSegments(sparGeometry, keep(new THREE.LineBasicMaterial({ color: 0x5a3a28 }))));
    kite.rotation.x = -0.35;
    kite.scale.setScalar(1.1);
    scene.add(kite);
    const TAIL = 18;
    const tailPoints = Array.from({ length: TAIL }, () => new THREE.Vector3());
    const tailGeometry = keep(new THREE.BufferGeometry().setFromPoints(tailPoints));
    const tailMaterial = keep(new THREE.LineBasicMaterial({ color: 0xfff1dc, transparent: true, opacity: 0.8 }));
    const tail = new THREE.Line(tailGeometry, tailMaterial);
    scene.add(tail);
    const bowGeometry = keep(new THREE.PlaneGeometry(0.16, 0.08));
    const bowMaterial = keep(new THREE.MeshBasicMaterial({ color: 0xe9774b, side: THREE.DoubleSide }));
    const bows = [4, 8, 12, 16].map(() => {
        const bow = new THREE.Mesh(bowGeometry, bowMaterial);
        scene.add(bow);
        return bow;
    });
    const glowLight = new THREE.PointLight(GLOW, 0, 4);
    scene.add(glowLight);

    let camY = null;
    let finished = null; // the pull-back: { from, to, look, at }
    let sway = 0;
    const look = new THREE.Vector3();

    function resize() {
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = w < h ? 72 : 58; // portrait sees more sky above and below
        camera.updateProjectionMatrix();
    }
    resize();

    function update(state, beat, dt) {
        const z = zOf(beat);
        const y = yOf(state.y);
        sway += dt;
        kite.position.set(still ? 0 : Math.sin(sway * 1.3) * 0.08, y, z);
        kite.rotation.z = still ? 0 : Math.sin(sway * 0.9) * 0.08;
        // The tail hangs back and down from the kite's foot, swinging a little.
        for (let i = 0; i < TAIL; i++) {
            const k = i / (TAIL - 1);
            tailPoints[i].set(kite.position.x + (still ? 0 : Math.sin(sway * 3 - i * 0.6) * 0.06 * k), y - 0.66 - k * 1.1, z + 0.2 + k * 1.8);
        }
        tailGeometry.setFromPoints(tailPoints);
        bows.forEach((bow, i) => bow.position.copy(tailPoints[[4, 8, 12, 16][i]]));
        tailMaterial.color.setHex(state.glow ? GLOW : 0xfff1dc);
        bowMaterial.color.setHex(state.glow ? GLOW : 0xe9774b);
        glowLight.position.set(kite.position.x, y - 1, z + 0.8);
        glowLight.intensity += ((state.glow ? 3 : 0) - glowLight.intensity) * Math.min(1, dt * 8);

        state.rings.forEach((ring, i) => {
            const shown = rings[i];
            if (shown.shown !== ring.state) {
                shown.shown = ring.state;
                if (ring.state === 'through') {
                    shown.material.color.setHex(THROUGH);
                    shown.pulse = still ? 0 : 1;
                } else if (ring.state === 'missed') {
                    shown.material.opacity = 0.25;
                }
            }
            if (shown.pulse > 0) {
                shown.pulse = Math.max(0, shown.pulse - dt * 3);
                shown.mesh.scale.setScalar(1 + 0.5 * shown.pulse);
            }
        });

        if (!finished) {
            camY = camY === null ? y : camY + (y - camY) * Math.min(1, dt * (still ? 2 : 3.5));
            camera.position.set(0, camY + 1.6, z + 6.5);
            look.set(0, camY + 0.6, z - 10);
            camera.lookAt(look);
        } else {
            finished.at = Math.min(1, finished.at + dt / (still ? 0.001 : 2.6));
            const e = finished.at < 0.5 ? 2 * finished.at * finished.at : 1 - (-2 * finished.at + 2) ** 2 / 2;
            camera.position.lerpVectors(finished.from, finished.to, e);
            look.lerpVectors(finished.fromLook, finished.look, e);
            camera.lookAt(look);
        }
    }

    /** The end: the trail the kite flew, drawn through the rings, and the camera pulled back to the side to see it whole. */
    function finish(state) {
        const flown = state.trail.filter((p) => p.beat >= 0);
        const every = Math.max(1, Math.ceil(flown.length / 400));
        const points = flown.filter((p, i) => i % every === 0).map((p) => new THREE.Vector3(0, yOf(p.y), zOf(p.beat)));
        if (points.length > 1) {
            // A glowing tube, thick enough to read from far back on a phone.
            const tube = keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 2, 0.22, 5, false));
            scene.add(new THREE.Mesh(tube, keep(new THREE.MeshBasicMaterial({ color: GLOW, fog: false }))));
        }
        kite.visible = false;
        tail.visible = false;
        bows.forEach((bow) => { bow.visible = false; });
        scene.fog = null;
        const middle = zOf(course.beats / 2);
        const span = (course.beats * BEAT) / 2;
        const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
        const across = Math.atan(Math.tan(vertical) * camera.aspect);
        const distance = Math.max(span / Math.tan(across), ((course.high - course.low) * UNIT) / Math.tan(vertical)) * 1.15;
        const centre = yOf((course.low + course.high) / 2);
        // Landscape: from the side, the melody's shape as a line across. Portrait: from behind and above the start, the
        // trail running away up the screen (side on, it would be a thread across a narrow screen).
        const portrait = camera.aspect < 1;
        finished = {
            from: camera.position.clone(),
            fromLook: look.clone(),
            to: portrait ? new THREE.Vector3(14, centre + 26, 30) : new THREE.Vector3(distance, centre + distance * 0.18, middle),
            look: portrait ? new THREE.Vector3(0, centre, middle - span * 0.1) : new THREE.Vector3(0, centre, middle),
            at: 0,
        };
    }

    return {
        update,
        finish,
        resize,
        render: () => renderer.render(scene, camera),
        dispose() {
            disposables.forEach((thing) => thing.dispose());
            renderer.dispose();
        },
    };
}
