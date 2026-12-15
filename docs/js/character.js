// Pembuatan & perubahan karakter: grup berisi beberapa bagian tubuh
// (badan, kepala, tangan, kaki), masing-masing dengan material sendiri
// agar warna tiap bagian bisa diatur terpisah.

import * as THREE from 'three';
import { state, updateGUIControls } from './state.js';

// Konversi '#2ecc71' -> 0x2ecc71 untuk Three.js
export function hexColorToInt(hex) {
    return parseInt(String(hex).replace('#', '0x'));
}

function createPartMesh(geometry, colorHex) {
    const material = new THREE.MeshStandardMaterial({ color: hexColorToInt(colorHex) });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

export function createCharacter() {
    const group = new THREE.Group();
    const defaultColor = '#2ecc71';

    // Badan (bagian utama — shape-nya bisa diganti lewat GUI)
    const body = createPartMesh(new THREE.BoxGeometry(1, 1, 1), defaultColor);

    // Kepala
    const head = createPartMesh(new THREE.SphereGeometry(0.32, 32, 32), defaultColor);
    head.position.set(0, 0.82, 0);

    // Tangan kiri & kanan
    const armLeft = createPartMesh(new THREE.BoxGeometry(0.24, 0.85, 0.24), defaultColor);
    armLeft.position.set(-0.64, 0.02, 0);
    const armRight = createPartMesh(new THREE.BoxGeometry(0.24, 0.85, 0.24), defaultColor);
    armRight.position.set(0.64, 0.02, 0);

    // Kaki kiri & kanan
    const legLeft = createPartMesh(new THREE.BoxGeometry(0.3, 0.7, 0.3), defaultColor);
    legLeft.position.set(-0.24, -0.85, 0);
    const legRight = createPartMesh(new THREE.BoxGeometry(0.3, 0.7, 0.3), defaultColor);
    legRight.position.set(0.24, -0.85, 0);

    group.userData.parts = { body, head, armLeft, armRight, legLeft, legRight };
    group.add(body, head, armLeft, armRight, legLeft, legRight);
    return group;
}

export function getBodyPart() {
    return (state.character && state.character.userData.parts) ? state.character.userData.parts.body : null;
}

export function getAllPartMeshes() {
    if (!state.character || !state.character.userData.parts) return [];
    const p = state.character.userData.parts;
    return [p.body, p.head, p.armLeft, p.armRight, p.legLeft, p.legRight].filter(Boolean);
}

// Jalankan callback untuk material semua bagian tubuh
export function forEachPartMaterial(callback) {
    getAllPartMeshes().forEach((mesh) => callback(mesh.material, mesh));
}

// Atur warna satu/lebih bagian tubuh, mis. setPartsColor(['head'], '#ff0000')
export function setPartsColor(partNames, hex) {
    if (!state.character || !state.character.userData.parts) return;
    partNames.forEach((name) => {
        const part = state.character.userData.parts[name];
        if (part) part.material.color.setHex(hexColorToInt(hex));
    });
}

// Tampilkan/sembunyikan satu/lebih bagian tubuh
export function setPartsVisible(partNames, visible) {
    if (!state.character || !state.character.userData.parts) return;
    partNames.forEach((name) => {
        const part = state.character.userData.parts[name];
        if (part) part.visible = visible;
    });
}

// Helper: cek apakah geometry badan saat ini sesuai dengan shape yang diminta
export function isSameShape(shape) {
    const body = getBodyPart();
    if (!body) return false;
    const map = {
        'Box': 'BoxGeometry',
        'Sphere': 'SphereGeometry',
        'Cone': 'ConeGeometry',
        'Cylinder': 'CylinderGeometry',
        'Torus': 'TorusGeometry'
    };
    return body.geometry.type === map[shape];
}

export function updateShadows() {
    const parts = getAllPartMeshes();
    const anyCast = parts.some((p) => p.castShadow);
    const anyReceive = parts.some((p) => p.receiveShadow);
    const enabled = anyCast || anyReceive;
    if (state.renderer && state.renderer.shadowMap.enabled !== enabled) {
        state.renderer.shadowMap.enabled = enabled;
        // Material perlu di-compile ulang saat shadow map diaktifkan/dinonaktifkan,
        // kalau tidak bayangan tidak muncul/hilang sampai material berubah.
        forEachPartMaterial((m) => m.needsUpdate = true);
    }
    if (state.directionalLight) state.directionalLight.castShadow = anyCast;
}

// Ganti shape badan saja; kepala/tangan/kaki tidak berubah.
// Material, posisi, rotasi, dan skala badan otomatis dipertahankan
// karena hanya geometry-nya yang diganti.
export function changeShape(shape) {
    const body = getBodyPart();
    if (!body) return;

    let geometry;
    switch (shape) {
        case 'Sphere':
            geometry = new THREE.SphereGeometry(0.5, 32, 32);
            break;
        case 'Cone':
            geometry = new THREE.ConeGeometry(0.5, 1, 32);
            break;
        case 'Cylinder':
            geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
            break;
        case 'Torus':
            geometry = new THREE.TorusGeometry(0.5, 0.2, 16, 100);
            break;
        default:
            geometry = new THREE.BoxGeometry(1, 1, 1);
    }

    const oldGeometry = body.geometry;
    body.geometry = geometry;
    if (oldGeometry) oldGeometry.dispose();

    // Perbarui kontrol GUI
    updateGUIControls();
}
