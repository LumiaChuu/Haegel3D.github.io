// Tekstur prosedural (canvas) — tidak perlu file eksternal.

import * as THREE from 'three';
import { forEachPartMaterial } from './character.js';

export function createProceduralTexture(type) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    if (type === 'Wood') {
        ctx.fillStyle = '#8d6e63';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = 'rgba(62,39,35,0.6)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 20; i++) {
            ctx.beginPath();
            ctx.moveTo(0, i * 13 + Math.random() * 5);
            ctx.bezierCurveTo(80, i * 13 + 10, 170, i * 13 - 10, 256, i * 13 + 5);
            ctx.stroke();
        }
    } else if (type === 'Metal') {
        ctx.fillStyle = '#b0bec5';
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 500; i++) {
            ctx.fillStyle = `rgba(${120 + Math.random() * 60},${140 + Math.random() * 60},${150 + Math.random() * 60},0.4)`;
            ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
        }
        ctx.strokeStyle = 'rgba(69,90,100,0.5)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 10; i++) {
            ctx.beginPath();
            ctx.moveTo(Math.random() * 256, 0);
            ctx.lineTo(Math.random() * 256, 256);
            ctx.stroke();
        }
    } else if (type === 'Brick') {
        ctx.fillStyle = '#a1887f';
        ctx.fillRect(0, 0, 256, 256);
        const bw = 64, bh = 32;
        for (let y = 0; y < 256 / bh; y++) {
            for (let x = -1; x < 256 / bw + 1; x++) {
                const offset = (y % 2) * bw / 2;
                ctx.fillStyle = `rgb(${150 + Math.random() * 40},${70 + Math.random() * 20},${50 + Math.random() * 20})`;
                ctx.fillRect(x * bw + offset + 2, y * bh + 2, bw - 4, bh - 4);
            }
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    // r152+: encoding diganti colorSpace untuk tekstur berwarna
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

export function changeTexture(textureName) {
    // Tekstur diterapkan ke semua bagian tubuh (badan, kepala, tangan, kaki).
    // Semua bagian memakai instance tekstur yang sama, jadi tekstur lama
    // cukup di-dispose sekali dari material pertama.
    const texture = (textureName === 'None') ? null : createProceduralTexture(textureName);
    let oldTexture = null;
    // Mesh bertanda noTexture (wajah, mata, permata LUMI) dilewati
    forEachPartMaterial((material) => {
        if (!oldTexture && material.map && material.map !== texture) {
            oldTexture = material.map;
        }
        material.map = texture;
        material.needsUpdate = true;
    }, { textureSafeOnly: true });
    if (oldTexture) oldTexture.dispose();
}
