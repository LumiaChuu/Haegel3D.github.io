import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { state } from './state.js';

const TONE_MAPPINGS = {
    None: THREE.NoToneMapping,
    ACES: THREE.ACESFilmicToneMapping,
    Reinhard: THREE.ReinhardToneMapping,
    Cineon: THREE.CineonToneMapping,
    Neutral: THREE.NeutralToneMapping
};

export function setupPostProcessing() {
    const renderer = state.renderer;
    const scene = state.scene;
    const camera = state.camera;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());

    const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
        samples: 4,
        type: THREE.HalfFloatType
    });
    state.composer = new EffectComposer(renderer, rt);
    state.composer.addPass(new RenderPass(scene, camera));

    state.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(size.x, size.y), 0.6, 0.4, 0.6
    );
    state.composer.addPass(state.bloomPass);
    state.composer.addPass(new OutputPass());
    applyPostProcessing();
}

export function applyPostProcessing() {
    const p = state.params;
    const renderer = state.renderer;
    if (!p || !renderer) return;
    renderer.toneMapping = TONE_MAPPINGS[p.toneMapping] ?? THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = p.toneMappingExposure ?? 1;
    if (state.bloomPass) {
        state.bloomPass.enabled = p.bloom !== false;
        state.bloomPass.strength = p.bloomStrength ?? 0.6;
        state.bloomPass.radius = p.bloomRadius ?? 0.4;
        state.bloomPass.threshold = p.bloomThreshold ?? 0.6;
    }
}
