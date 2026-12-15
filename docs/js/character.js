// Pembuatan & perubahan karakter: grup berisi beberapa bagian tubuh
// (badan, kepala, tangan, kaki), masing-masing dengan material sendiri
// agar warna tiap bagian bisa diatur terpisah.

import * as THREE from 'three';
import { state, updateGUIControls } from './state.js';
import { createLumiCharacter, LUMI_PALETTE } from './lumi.js';

export { LUMI_PALETTE };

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

export function createCharacter(modelType) {
    if (modelType === 'LUMI') return createLumiCharacter();
    const group = new THREE.Group();
    group.name = 'Blocky';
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
    return [p.body, p.head, p.armLeft, p.armRight, p.legLeft, p.legRight, p.skirt].filter(Boolean);
}

// Semua mesh di dalam grup karakter (termasuk detail LUMI & duplikat editor)
export function getAllMeshes() {
    if (!state.character) return [];
    const meshes = [];
    state.character.traverse((obj) => {
        if (obj.isMesh) meshes.push(obj);
    });
    return meshes;
}

// Mesh bagian tubuh bawaan saja (tanpa duplikat) — untuk warna & tekstur.
export function getPartMeshes() {
    const meshes = [];
    getAllPartMeshes().forEach((part) => {
        part.traverse((obj) => {
            if (obj.isMesh) meshes.push(obj);
        });
    });
    return meshes;
}

// Jalankan callback untuk material semua bagian tubuh.
// opts.tintableOnly: lewati mesh bertanda noTint (detail tetap LUMI).
// opts.textureSafeOnly: lewati mesh bertanda noTexture (wajah/permata).
export function forEachPartMaterial(callback, opts = {}) {
    getPartMeshes().forEach((mesh) => {
        if (opts.tintableOnly && mesh.userData.noTint) return;
        if (opts.textureSafeOnly && mesh.userData.noTexture) return;
        callback(mesh.material, mesh);
    });
}

// Atur warna satu/lebih bagian tubuh, mis. setPartsColor(['head'], '#ff0000').
// Untuk grup (LUMI), warna diterapkan ke semua mesh tintable di dalamnya;
// mesh bertanda noTint (rambut, wajah, aksesori) tidak ikut berubah.
export function setPartsColor(partNames, hex) {
    if (!state.character || !state.character.userData.parts) return;
    const colorInt = hexColorToInt(hex);
    partNames.forEach((name) => {
        const part = state.character.userData.parts[name];
        if (!part) return;
        part.traverse((obj) => {
            if (obj.isMesh && obj.material && obj.material.color && !obj.userData.noTint) {
                obj.material.color.setHex(colorInt);
            }
        });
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

// Buang geometry & material milik grup lama (hati-hati: duplikat editor
// berbagi geometry dengan aslinya, jadi hanya dipakai saat ganti model).
function disposeGroup(group) {
    const geometries = new Set();
    const materials = new Set();
    group.traverse((obj) => {
        if (obj.isMesh) {
            if (obj.geometry) geometries.add(obj.geometry);
            if (obj.material) materials.add(obj.material);
        }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
}

// Ganti model contoh (Blocky <-> LUMI). Grup lama dibuang dari scene,
// seleksi editor dikosongkan lewat callback state bila tersedia.
export function switchModel(modelType) {
    const old = state.character;
    if (old && old.userData.modelType === modelType) return old;
    const fresh = createCharacter(modelType);
    fresh.userData._freshModel = true;
    if (old) {
        if (state.scene) state.scene.remove(old);
        disposeGroup(old);
    }
    state.character = fresh;
    if (state.scene) state.scene.add(fresh);
    if (typeof state.onCharacterReplaced === 'function') state.onCharacterReplaced();
    return fresh;
}

// Kembalikan transform sebuah objek ke posisi awal pembuatannya
// (dipakai tombol Reset Transform untuk grup LUMI).
export function resetObjectTransform(obj) {
    if (!obj || !obj.userData.initialPosition) return false;
    obj.position.copy(obj.userData.initialPosition);
    obj.rotation.copy(obj.userData.initialRotation);
    obj.scale.copy(obj.userData.initialScale);
    return true;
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
