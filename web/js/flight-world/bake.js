// A small darkroom for the grand land (docs/fly-worlds-plan.md): pictures the painters need made once on the graphics chip, before
// the flight: the mountains' relief (range.js), the trees and the clouds, dab by dab (dabs.js). Nothing here runs during a song.

import * as THREE from 'three';

/** `bakery(renderer)`: `sheet(width, height, options)` a target, `wash(target, glsl, uniforms)` a full-sheet pass, `draw(target, scene, camera)`, `read(target)`. */
export function bakery(renderer, keep) {
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const page = new THREE.PlaneGeometry(2, 2);
    const using = (target, paint) => {
        const before = renderer.getRenderTarget();
        const auto = renderer.autoClear;
        const color = renderer.getClearColor(new THREE.Color());
        const alpha = renderer.getClearAlpha();
        renderer.autoClear = true;
        renderer.setClearColor(0x000000, 0);
        renderer.setRenderTarget(target);
        paint();
        renderer.setRenderTarget(before);
        renderer.setClearColor(color, alpha);
        renderer.autoClear = auto;
    };
    return {
        sheet(width, height, { mips = false, samples = 0, wrap = THREE.ClampToEdgeWrapping, sharp = false, depth = false } = {}) {
            return keep(new THREE.WebGLRenderTarget(width, height, { depthBuffer: depth, samples, generateMipmaps: mips, wrapS: wrap, wrapT: wrap, magFilter: sharp ? THREE.NearestFilter : THREE.LinearFilter, minFilter: mips ? THREE.LinearMipmapLinearFilter : sharp ? THREE.NearestFilter : THREE.LinearFilter }));
        },
        wash(target, fragmentShader, uniforms = {}) {
            const material = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader });
            const scene = new THREE.Scene();
            const mesh = new THREE.Mesh(page, material);
            mesh.frustumCulled = false;
            scene.add(mesh);
            using(target, () => renderer.render(scene, flat));
            material.dispose();
        },
        draw(target, scene, camera) {
            using(target, () => renderer.render(scene, camera));
        },
        read(target) {
            const pixels = new Uint8Array(target.width * target.height * 4);
            renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
            return pixels;
        },
    };
}
