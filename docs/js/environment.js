// Environment map prosedural bergaya HDRI.
// Canvas equirectangular dibuat di browser lalu dikonversi dengan
// PMREMGenerator menjadi scene.environment (pencahayaan/refleksi IBL
// untuk MeshStandardMaterial) — tidak perlu file .hdr eksternal.

import * as THREE from 'three';
import { state } from './state.js';
import { forEachPartMaterial } from './character.js';

export function createEnvironmentCanvas(preset) {
    const canvas = document.createElement('canvas');
    // Resolusi adaptif: HP kecil memakai canvas lebih kecil agar PMREM
    // lebih cepat & hemat memori (hasil visual nyaris sama).
    const smallScreen = Math.min(window.innerWidth, window.innerHeight) <= 480;
    canvas.width = smallScreen ? 512 : 1024;
    canvas.height = smallScreen ? 256 : 512;
    const ctx = canvas.getContext('2d');
    // Semua gambar di bawah dirancang pada kanvas referensi 1024x512.
    // Skala koordinat agar resolusi mobile 512x256 tetap menampilkan seluruh HDRI.
    ctx.scale(canvas.width / 1024, canvas.height / 512);

    function panel(x, y, w, h, color) {
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 60;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        ctx.fillRect(x, y, w, h);
        ctx.restore();
    }

    function glow(x, y, r, inner, outer) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, inner);
        g.addColorStop(1, outer);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    if (preset === 'Sunset') {
        const sky = ctx.createLinearGradient(0, 0, 0, 512);
        sky.addColorStop(0, '#1e1b4b');
        sky.addColorStop(0.35, '#7c2d12');
        sky.addColorStop(0.55, '#f97316');
        sky.addColorStop(0.68, '#facc15');
        sky.addColorStop(0.72, '#431407');
        sky.addColorStop(1, '#111827');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 1024, 512);

        glow(720, 330, 190, 'rgba(255,244,214,0.95)', 'rgba(255,140,0,0)');
        glow(720, 330, 60, 'rgba(255,255,255,1)', 'rgba(255,200,80,0)');

        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        [120, 300, 520, 860].forEach((x, i) => {
            ctx.beginPath();
            ctx.ellipse(x, 120 + i * 35, 120, 16, 0, 0, Math.PI * 2);
            ctx.fill();
        });
    } else if (preset === 'Forest') {
        const sky = ctx.createLinearGradient(0, 0, 0, 512);
        sky.addColorStop(0, '#7dd3fc');
        sky.addColorStop(0.45, '#d9f99d');
        sky.addColorStop(0.62, '#4d7c0f');
        sky.addColorStop(1, '#365314');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 1024, 512);

        glow(250, 110, 150, 'rgba(255,255,230,0.9)', 'rgba(255,255,180,0)');

        const greens = ['#166534', '#15803d', '#22c55e', '#14532d'];
        for (let i = 0; i < 46; i++) {
            const x = Math.random() * 1024;
            const y = 190 + Math.random() * 150;
            const r = 26 + Math.random() * 55;
            ctx.fillStyle = greens[i % greens.length];
            ctx.globalAlpha = 0.75;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.fillStyle = '#713f12';
        for (let i = 0; i < 14; i++) {
            ctx.fillRect(Math.random() * 1024, 300, 7, 130);
        }

        const ground = ctx.createLinearGradient(0, 380, 0, 512);
        ground.addColorStop(0, '#4d7c0f');
        ground.addColorStop(1, '#1a2e05');
        ctx.fillStyle = ground;
        ctx.fillRect(0, 380, 1024, 132);
    } else {
        // Studio (default): softbox terang di atas latar abu-abu
        const bg = ctx.createLinearGradient(0, 0, 0, 512);
        bg.addColorStop(0, '#f8fafc');
        bg.addColorStop(0.45, '#cbd5e1');
        bg.addColorStop(0.72, '#64748b');
        bg.addColorStop(1, '#1e293b');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 1024, 512);

        panel(110, 60, 280, 130, 'rgba(255,255,255,0.98)');
        panel(690, 80, 190, 230, 'rgba(165,243,252,0.9)');
        panel(880, 230, 110, 190, 'rgba(254,215,170,0.9)');
        panel(300, 300, 420, 34, 'rgba(255,255,255,0.55)');

        glow(512, 150, 260, 'rgba(255,255,255,0.5)', 'rgba(255,255,255,0)');
    }

    return canvas;
}

// Terapkan environment preset aktif ke scene & material karakter.
export function applyEnvironment() {
    if (!state.scene || !state.renderer) return;

    const preset = (state.params && state.params.environment) || 'Studio';
    const intensity = (state.params && typeof state.params.envIntensity === 'number') ? state.params.envIntensity : 1;

    if (preset === 'None') {
        if (state.environmentRenderTarget) {
            state.environmentRenderTarget.dispose();
            state.environmentRenderTarget = null;
        }
        state.scene.environment = null;
        forEachPartMaterial((material) => {
            material.envMapIntensity = 0;
            material.needsUpdate = true;
        });
        return;
    }

    const texture = new THREE.CanvasTexture(createEnvironmentCanvas(preset));
    texture.mapping = THREE.EquirectangularReflectionMapping;
    // r152+: encoding diganti colorSpace untuk tekstur berwarna
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;

    const pmrem = new THREE.PMREMGenerator(state.renderer);
    pmrem.compileEquirectangularShader();
    const renderTarget = pmrem.fromEquirectangular(texture);

    if (state.environmentRenderTarget) state.environmentRenderTarget.dispose();
    state.environmentRenderTarget = renderTarget;
    state.scene.environment = renderTarget.texture;

    texture.dispose();
    pmrem.dispose();

    forEachPartMaterial((material) => {
        material.envMapIntensity = intensity;
        material.needsUpdate = true;
    });
}
