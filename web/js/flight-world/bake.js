// A small darkroom for the grand land (docs/fly-worlds-plan.md): pictures the painters need made once on the graphics chip, before
// the flight: the mountains' relief (range.js), the trees and the clouds, dab by dab (dabs.js). Nothing here runs during a song but the northern lights (northern.js), a little of them now and then. `fine`: a sheet that holds more than 0 to 1, or null where the graphics have none.

import * as THREE from 'three';

/** `bakery(renderer)`: `sheet(width, height, options)` a target, `wash(target, glsl, uniforms)` a full-sheet pass, `brush(glsl, uniforms)` one to paint with again, `draw(target, scene, camera)`, `read(target)`. */
export function bakery(renderer, keep) {
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const page = keep(new THREE.PlaneGeometry(2, 2));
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
    // A sheet drawn with its edges smoothed was drawn four times over, and three.js would keep all four (28 MB of a phone's memory for the
    // trees): once it's finished only the picture itself is wanted.
    const dry = (target) => {
        const kept = renderer.properties.get(target);
        const gl = renderer.getContext();
        if (!kept.__webglMultisampledFramebuffer) return;
        gl.deleteFramebuffer(kept.__webglMultisampledFramebuffer);
        for (const wet of kept.__webglColorRenderbuffer ?? []) if (wet) gl.deleteRenderbuffer(wet);
        if (kept.__webglDepthRenderbuffer) gl.deleteRenderbuffer(kept.__webglDepthRenderbuffer);
        Object.assign(kept, { __webglMultisampledFramebuffer: undefined, __webglColorRenderbuffer: undefined, __webglDepthRenderbuffer: undefined });
        target.samples = 0;
        renderer.resetState();
    };
    return {
        sheet(width, height, { mips = false, samples = 0, wrap = THREE.ClampToEdgeWrapping, sharp = false, depth = false, fine = false } = {}) {
            if (fine && !renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
            return keep(new THREE.WebGLRenderTarget(width, height, { depthBuffer: depth, samples, type: fine ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: mips, wrapS: wrap, wrapT: wrap, magFilter: sharp ? THREE.NearestFilter : THREE.LinearFilter, minFilter: mips ? THREE.LinearMipmapLinearFilter : sharp ? THREE.NearestFilter : THREE.LinearFilter }));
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
        /** A wash kept wet, for what's painted again and again: `(target, from, to)` paints the sheet between two heights, 0 to 1, and leaves the rest of it. Let go by whoever keeps it. */
        brush(fragmentShader, uniforms) {
            const material = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader });
            const scene = new THREE.Scene();
            const mesh = new THREE.Mesh(page, material);
            mesh.frustumCulled = false;
            scene.add(mesh);
            const paint = (target, from = 0, to = 1) => {
                const [low, high] = [from, to].map((at) => Math.round(at * target.height));
                target.scissorTest = true;
                target.scissor.set(0, low, target.width, high - low);
                using(target, () => renderer.render(scene, flat));
            };
            paint.dispose = () => material.dispose();
            return paint;
        },
        draw(target, scene, camera) {
            using(target, () => renderer.render(scene, camera));
            if (target.samples) dry(target);
        },
        read(target) {
            const pixels = new Uint8Array(target.width * target.height * 4);
            renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
            return pixels;
        },
    };
}
