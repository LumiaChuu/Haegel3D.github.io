import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { state } from './state.js';

// NeutralToneMapping baru tersedia di three r162+; di r160 nilainya undefined.
// Jangan daftarkan bila tidak ada — renderer.toneMapping = undefined membuat render crash.
const TONE_MAPPINGS = {
    None: THREE.NoToneMapping,
    ACES: THREE.ACESFilmicToneMapping,
    Reinhard: THREE.ReinhardToneMapping,
    Cineon: THREE.CineonToneMapping
};
if (THREE.NeutralToneMapping !== undefined) {
    TONE_MAPPINGS.Neutral = THREE.NeutralToneMapping;
}

export function setupPostProcessing() {
    const renderer = state.renderer;
    const scene = state.scene;
    const camera = state.camera;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());

    // MSAA dan format render target mengikuti profil GPU/perangkat.
    const profile = state.performanceProfile || { composerSamples: 2, renderTargetType: 'half-float' };
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
        samples: profile.composerSamples,
        type: profile.renderTargetType === 'byte' ? THREE.UnsignedByteType : THREE.HalfFloatType,
        depthBuffer: true,
        stencilBuffer: false
    });
    state.composer = new EffectComposer(renderer, rt);
    // Samakan pixelRatio composer dengan renderer sejak awal
    state.composer.setPixelRatio(renderer.getPixelRatio());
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
    // Nilai tone mapping tak dikenal (mis. preset lama berisi 'Neutral'
    // di three r160) jatuh ke ACES, bukan undefined yang membuat render crash.
    if (!(p.toneMapping in TONE_MAPPINGS)) p.toneMapping = 'ACES';
    renderer.toneMapping = TONE_MAPPINGS[p.toneMapping];
    renderer.toneMappingExposure = p.toneMappingExposure ?? 1;
    if (state.bloomPass) {
        state.bloomPass.enabled = p.bloom !== false;
        state.bloomPass.strength = p.bloomStrength ?? 0.6;
        state.bloomPass.radius = p.bloomRadius ?? 0.4;
        state.bloomPass.threshold = p.bloomThreshold ?? 0.6;
    }
}
