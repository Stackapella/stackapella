// The little steam train (docs/fly-worlds-plan.md): it comes out of one hillside, over the viaduct below the flight and into the other, with a
// chuff to every half beat of the song, its rods going round and its carriage windows lit when it's dark.

import * as THREE from 'three';
import { Shapes } from '../build.js';
import { BENT, HAND, PAINT, SURFACE } from '../paint.js';
import { SMOKE } from './spray.js';

const WHEEL = 0.52;

function cars() {
    const engine = new Shapes().at(0, 0, 0);
    const [green, dark, brass, red] = [0x2f6a58, 0x34323c, 0xe2b45c, 0xb84a3a];
    // Along x, its nose at +x. The boiler is a turned shape laid on its side.
    const barrel = (r0, r1, x0, x1, y, hex) => {
        engine.dress(hex);
        const n = 12;
        for (let i = 0; i < n; i++) {
            const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
            engine.face([[x0, y + Math.sin(a) * r0, Math.cos(a) * r0], [x1, y + Math.sin(a) * r1, Math.cos(a) * r1], [x1, y + Math.sin(b) * r1, Math.cos(b) * r1], [x0, y + Math.sin(b) * r0, Math.cos(b) * r0]]);
            engine.face([[x1, y, 0], [x1, y + Math.sin(b) * r1, Math.cos(b) * r1], [x1, y + Math.sin(a) * r1, Math.cos(a) * r1]]);
        }
    };
    barrel(0.72, 0.72, -0.9, 2.15, 1.62, green);
    barrel(0.76, 0.76, 2.15, 2.65, 1.62, dark);
    for (const x of [-0.3, 0.7, 1.7]) barrel(0.75, 0.75, x, x + 0.08, 1.62, brass);
    engine.dress(dark).box(5.3, 0.28, 1.5, { x: 0.2, y: 0.74 });
    engine.dress(red).box(0.16, 0.42, 1.9, { x: 2.92, y: 0.66 });
    engine.at(2.38, 2.2, 0).dress(dark).turned([[0.22, 0], [0.2, 0.75], [0.34, 1.02], [0.3, 1.06], [0, 1.0]], 10);
    engine.at(1.25, 2.2, 0).dress(brass).turned([[0.3, 0], [0.3, 0.3], [0.18, 0.48], [0, 0.52]], 10);
    engine.at(0.3, 2.2, 0).dress(green).turned([[0.27, 0], [0.27, 0.22], [0, 0.4]], 10);
    engine.at(0, 0, 0).dress(green).box(1.45, 1.55, 1.8, { x: -1.65, y: 1 });
    engine.dress(dark).box(1.8, 0.14, 2.1, { x: -1.7, y: 2.86 }).box(0.1, 0.42, 1.5, { x: -0.93, y: 2.45 }).box(0.1, 0.42, 1.5, { x: -2.36, y: 2.45 });
    // Its tender, heaped with coal.
    engine.dress(green).box(2.1, 1.05, 1.75, { x: -3.75, y: 0.95 });
    engine.dress(dark).box(1.7, 0.32, 1.35, { x: -3.75, y: 1.95 }).box(2.3, 0.2, 1.5, { x: -3.75, y: 0.78 });
    const carriage = new Shapes().at(0, 0, 0);
    carriage.dress(0x7c3f3c, 0, 0.3).box(6.2, 0.95, 1.95, { y: 0.8 });
    carriage.dress(0xf2e2c2, 1, 0.45).box(6.2, 1.15, 1.93, { y: 1.75, top: false });
    carriage.dress(0x5b5662, 0, 0.3).box(6.4, 0.16, 2.15, { y: 2.9 }).box(6.0, 0.18, 1.5, { y: 3.05 }).box(5.4, 0.16, 1.4, { y: 0.62 });
    return { engine: engine.geometry(), carriage: carriage.geometry() };
}

/** An act for life.js: `{ from, to, update(beat, dt), hide() }`. */
export function train(scene, U, { span = [], line = null, deck = line?.deck, side, listen, lay, air, roll, seconds, still, snow, BEAT, keep }) {
    const [middle, , , , at] = span;
    const { engine, carriage } = cars();
    // Past its tunnel's mouth there's nothing of it to see: which way the line runs, and how far along that is.
    const gate = { value: line ? new THREE.Vector3(line.dx, line.dz, line.x * line.dx + line.z * line.dz + line.gate) : new THREE.Vector3(0, 0, 1) };
    const material = keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, uSnow: { value: snow ? 1 : 0 }, uGate: gate },
        vertexShader: /* glsl */ `attribute vec3 aColor; attribute vec4 aExtra; varying vec3 vColor; varying vec4 vExtra; varying vec2 vAt;
${SURFACE}
void main() { vColor = aColor; vExtra = aExtra; vAt = position.xy; surface(modelMatrix * vec4(position, 1.0), normalize(mat3(modelMatrix) * normal)); }`,
        fragmentShader: /* glsl */ `varying vec3 vColor; varying vec4 vExtra; varying vec2 vAt; varying vec3 vWorld, vNormal; varying float vDist; uniform float uSnow; uniform vec3 uGate;
${PAINT}
${HAND}
void main() {
    if (dot(vWorld.xz, uGate.xy) > uGate.z) discard;
    vec3 n = normalize(vNormal); vec3 v = normalize(cameraPosition - vWorld); if (dot(n, v) < 0.0) n = -n;
    vec4 m = nz(vAt * 0.12);
    vec3 lit = vColor, shade = vColor * vec3(0.62, 0.62, 0.74);
    if (uSnow > 0.5) { float lies = smoothstep(0.6, 0.85, n.y); lit = mix(lit, vec3(0.98), lies * 0.8); shade = mix(shade, vec3(0.74, 0.8, 0.92), lies * 0.8); }
    float tone = toneOf(n, m.r); vec4 f = nz(vAt * 0.43);
    vec3 c = touched(laidOn(lit, shade, tone, m.g * 0.5 + f.r * 0.5, smoothstep(0.55, 0.75, m.b)), tone, vec4(m.g, f.g, f.b, m.a));
    if (vExtra.z > 0.5) {
        vec2 f = vec2(fract(vAt.x / 1.02 + 0.5) - 0.5, (vAt.y - 2.34) / 0.72);
        float pane = (1.0 - smoothstep(0.27, 0.31, abs(f.x))) * (1.0 - smoothstep(0.42, 0.5, abs(f.y))) * step(abs(vNormal.x), 0.5);
        float dark = clamp(uNight * 1.2 + uDusk * 0.75, 0.0, 1.0);
        c = mix(c, mix(vColor * uFill * 0.4, vec3(1.0, 0.8, 0.47), dark), pane);
    }
    c += uHigh * pow(max(n.y, 0.0), 6.0) * 0.12 * (1.0 - uNight);
    c += uGlow * uDusk * (1.0 - uNight) * pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.4;
    gl_FragColor = vec4(inAir(c, vWorld, vDist), 1.0);
}`,
    }));
    keep(engine);
    keep(carriage);
    const go = line ? 1 : -side; // it comes from the side the place's sights are on
    const whole = new THREE.Group();
    whole.position.set(middle, deck + 0.62, -at * BEAT);
    whole.rotation.y = line ? Math.atan2(-line.dz, line.dx) : go > 0 ? 0 : Math.PI;
    const add = (geometry, x) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.x = x;
        mesh.renderOrder = -4;
        mesh.frustumCulled = false;
        whole.add(mesh);
        return mesh;
    };
    add(engine, 0);
    const wagons = (line ? [-8.2, -14.9] : [-8.2, -14.9, -21.6]).map((x) => add(carriage, x));
    // Wheels: spoked, all in one draw, and the rod that joins the drivers.
    const wheel = keep(new THREE.CircleGeometry(1, 16));
    const spokes = keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { ...U, uGate: gate },
        vertexShader: /* glsl */ `${BENT} varying vec2 vUv; varying vec3 vWorld; varying float vDist; void main() { vUv = position.xy; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = w.xyz; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * bent(mv); }`,
        fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vWorld; varying float vDist; uniform vec3 uGate;
${PAINT}
void main() { if (dot(vWorld.xz, uGate.xy) > uGate.z) discard; float r = length(vUv); float a = atan(vUv.y, vUv.x); float spoke = smoothstep(0.72, 0.9, abs(cos(a * 4.0))); if (r > 0.3 && r < 0.78 && spoke < 0.5) discard;
    vec3 c = mix(vec3(0.62, 0.24, 0.2), vec3(0.24, 0.23, 0.28), step(0.8, r)) * mix(uFill, uLightColor, 0.6); gl_FragColor = vec4(inAir(c, vWorld, vDist), 1.0); }`,
    }));
    const wheels = [];
    for (const [x, r] of [[-1.55, 0.72], [-0.1, 0.72], [1.35, 0.72], [2.45, 0.4], [-3.1, WHEEL], [-4.4, WHEEL]]) wheels.push([x, r]);
    for (const w of wagons) for (const x of [-2.3, -1.4, 1.4, 2.3]) wheels.push([w.position.x + x, 0.42]);
    const turning = new THREE.InstancedMesh(wheel, spokes, wheels.length);
    turning.frustumCulled = false;
    turning.renderOrder = -4;
    whole.add(turning);
    const rod = new THREE.Mesh(keep(new THREE.BoxGeometry(3.1, 0.11, 0.06)), keep(new THREE.ShaderMaterial({ uniforms: U, vertexShader: `${BENT} void main() { gl_Position = projectionMatrix * bent(modelViewMatrix * vec4(position, 1.0)); }`, fragmentShader: `${PAINT} void main() { gl_FragColor = vec4(vec3(0.85, 0.82, 0.78) * mix(uFill, uLightColor, 0.7), 1.0); }` })));
    rod.renderOrder = -4;
    whole.add(rod);
    whole.visible = false;
    scene.add(whole);
    // The near side is the one that faces the flight.
    const near = line ? -side : go > 0 ? 1 : -1;
    const speed = 5.6; // units a beat
    const over = at - 8; // its engine is under the way as you come up to it
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const axis = new THREE.Vector3(0, 0, 1);
    const place = new THREE.Vector3();
    const size = new THREE.Vector3();
    let chuff = null;
    let blown = -99; // the beat it last blew one: one at a time, with clear air round it
    let caught = null; // how many rings had been flown through when it last looked
    return {
        from: line ? line.from - 22 : at - 24, to: line ? line.to + 6 : at + 3,
        update(beat) {
            // Beside you it stands on its line with steam up, draws away as you come near, and keeps just as far ahead till it's in its tunnel:
            // any nearer and its carriages would lie behind the notes to be sung next.
            const x = line ? 20 + (still ? 8 : 2.5 * Math.log(1 + Math.exp(Math.min(40, (20 + BEAT * (beat - line.from)) / 2.5)))) : still ? 6 : (beat - over) * speed;
            whole.visible = line ? x < line.gate + 19 : Math.abs(x) < 78;
            whole.position.x = line ? line.x + line.dx * x : middle + go * x;
            if (line) whole.position.z = line.z + line.dz * x;
            whole.position.y = deck + 0.62 + (still ? 0 : Math.sin(beat * Math.PI * 4) * 0.012);
            wheels.forEach(([wx, r], i) => {
                q.setFromAxisAngle(axis, (-x / r) * 1);
                m.compose(place.set(wx, r + 0.02, near * 0.98), q, size.set(r, r, 1));
                turning.setMatrixAt(i, m);
            });
            turning.instanceMatrix.needsUpdate = true;
            const a = -x / 0.72;
            rod.visible = !line || x + 1.6 < line.gate;
            const inside = line && x + 2.4 > line.gate; // its steam stays in the tunnel with it
            rod.position.set(-0.1 + Math.cos(a) * 0.38, 0.74 + Math.sin(a) * 0.38, near * 1.05);
            // It has seen you: for a ring caught beside it, a ring of its own, blown up out of its smoke.
            const rings = listen?.caught() ?? 0;
            if (caught !== null && rings > caught && whole.visible && !inside && !still && beat - blown > 5) {
                blown = beat;
                const nose = [whole.position.x + (line ? line.dx : go) * 2.38, whole.position.y + 3.5, whole.position.z + (line ? line.dz * 2.38 : 0)];
                for (let i = 0; i < 32; i++) {
                    const a = (i / 32) * Math.PI * 2;
                    const [c, s] = [Math.cos(a), Math.sin(a)];
                    air.throw(SMOKE, [nose[0] + c * 0.35, nose[1] + s * 0.35, nose[2] + 0.4], [c * 1.6 + side * 0.45, s * 1.6 + 5.2, 0], 2.8, 0.55, 1.4, 0.22, 0.95);
                }
            }
            caught = rings;
            const now = Math.floor(beat * 2);
            if (still || now === chuff || !whole.visible || inside) return;
            chuff = now;
            if (beat - blown < 1.6) return; // and it holds its breath a moment, so the ring is seen
            const px = whole.position.x + (line ? line.dx : go) * 2.38;
            if (line) {
                // Its steam goes up and away from the way, never across a ring.
                for (let i = 0; i < 2; i++) air.throw(SMOKE, [px, whole.position.y + 3.3, whole.position.z + line.dz * 2.38], [side * (1.2 + roll()), 2.6, 0], 4.2, 0.9, 3.4 + roll() * 1.6, 0.5, U.uNight.value > 0.3 ? 0.75 : 0.3);
                return;
            }
            // A strong beat and a light one; quieter as it passes under the way, so the next ring stays clear.
            const strong = now % 2 ? 0.72 : 1;
            const quiet = Math.abs(px - middle) < 6 ? 0.7 : 1;
            for (let i = 0; i < 2; i++) air.throw(SMOKE, [px + (roll() - 0.5) * 0.2, whole.position.y + 3.3, whole.position.z], [((go * speed) / seconds) * 0.32, 2.7 * strong * quiet, 0], 4.8 * quiet, 1.35, (5 + roll() * 1.4) * strong * quiet, 0.34, 0.5);
            if (now % 4 === 0) air.throw(SMOKE, [px, whole.position.y + 0.8, whole.position.z + 1.1], [0, 0.3, 2.4], 1.1, 0.3, 1.3, 0.1);
        },
        hide() { whole.visible = false; },
    };
}
