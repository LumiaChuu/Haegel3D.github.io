// Simpan / muat / reset preset konfigurasi ke localStorage.

import { state, STORAGE_KEY, getDefaultParams, updateGUIControls } from './state.js';
import { hexColorToInt, setPartsColor, setPartsVisible, forEachPartMaterial, getAllPartMeshes, getPartMeshes, isSameShape, changeShape, updateShadows, switchModel, LUMI_PALETTE } from './character.js';
import { changeTexture } from './textures.js';
import { applyEnvironment } from './environment.js';
import { applyPostProcessing } from './postprocessing.js';
import { applyShading } from './editor.js';

export function savePreset() {
    try {
        const preset = { ...state.params };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(preset));
        alert('Preset berhasil disimpan!');
    } catch (err) {
        console.error('Gagal menyimpan preset:', err);
        alert('Gagal menyimpan preset: ' + err.message);
    }
}

export function loadPreset() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) {
            alert('Belum ada preset tersimpan. Silakan simpan preset terlebih dahulu.');
            return false;
        }
        const preset = JSON.parse(saved);
        // Merge di atas default agar preset lama (tanpa field baru) tidak
        // meninggalkan nilai undefined yang membuat material/lighting crash.
        Object.assign(state.params, getDefaultParams(), preset);
        applyPreset();
        updateGUIControls();
        alert('Preset berhasil dimuat!');
        return true;
    } catch (err) {
        console.error('Gagal memuat preset:', err);
        alert('Gagal memuat preset: ' + err.message);
        return false;
    }
}

// Kembalikan semua pengaturan ke default (preset tersimpan di localStorage tidak dihapus)
export function resetToDefaults() {
    if (!confirm('Reset semua pengaturan ke default? Perubahan yang belum disimpan akan hilang.')) {
        return;
    }
    Object.assign(state.params, getDefaultParams());
    applyPreset();
    updateGUIControls();
}

// Terapkan seluruh `params` ke karakter, lighting, dan background.
// opts.fromHistory: dipanggil dari undo/redo — jangan timpa warna model
// dengan palet default, dan jangan catat riwayat baru.
export function applyPreset(opts = {}) {
    const params = state.params;
    if (!params) return;

    // Ganti model contoh bila berbeda (Blocky <-> LUMI)
    const wantedModel = params.model || 'Blocky';
    if (!state.character || state.character.userData.modelType !== wantedModel) {
        switchModel(wantedModel);
    }
    const character = state.character;
    if (!character) return;
    const isLumi = wantedModel === 'LUMI';

    // Model baru saja dibuat: pakai palet warnanya kecuali saat restore
    // history (snapshot sudah membawa warna persisnya).
    if (isLumi && !opts.fromHistory) {
        const fresh = character.userData._freshModel;
        if (fresh) {
            params.color = LUMI_PALETTE.color;
            params.headColor = LUMI_PALETTE.headColor;
            params.armsColor = LUMI_PALETTE.armsColor;
            params.legsColor = LUMI_PALETTE.legsColor;
            character.userData._freshModel = false;
        }
    }

    // Transformasi
    character.scale.set(params.scaleX, params.scaleY, params.scaleZ);
    character.rotation.set(params.rotateX, params.rotateY, params.rotateZ);
    character.position.set(params.positionX, params.positionY, params.positionZ);

    // Material (semua bagian tubuh). Mesh bertanda noTint pada LUMI
    // (rambut, mata, aksesori) tidak ikut berubah warnanya di sini.
    setPartsColor(['body'], params.color);
    forEachPartMaterial((material) => {
        material.wireframe = params.wireframe;
        material.roughness = params.roughness;
        material.metalness = params.metalness;
        material.emissive.setHex(hexColorToInt(params.emissive));
        material.emissiveIntensity = params.emissiveIntensity;
    }, { tintableOnly: true });

    // Warna per bagian tubuh (preset lama tanpa field ini memakai params.color)
    setPartsColor(['head'], params.headColor || params.color);
    setPartsColor(['armLeft', 'armRight'], params.armsColor || params.color);
    setPartsColor(['legLeft', 'legRight'], params.legsColor || params.color);

    // Visibilitas per bagian tubuh (preset lama: semua tampil)
    setPartsVisible(['head'], params.showHead !== false);
    setPartsVisible(['armLeft', 'armRight'], params.showArms !== false);
    setPartsVisible(['legLeft', 'legRight'], params.showLegs !== false);

    // Texture
    changeTexture(params.texture);

    // Mode shading (Material/Wireframe/Solid) — sinkron dengan panel editor
    applyShading(params.shading || 'material');

    // Shape badan: hanya geometry badan yang diganti bila berbeda
    if (!isSameShape(params.shape)) {
        changeShape(params.shape);
    }

    // Shadow (semua bagian tubuh). Mesh detail LUMI bertanda noShadow
    // (wajah, kilau) tetap tidak cast bayangan.
    getPartMeshes().forEach((mesh) => {
        if (mesh.userData.noShadow) return;
        mesh.castShadow = params.castShadow;
        mesh.receiveShadow = params.receiveShadow;
    });
    updateShadows();

    // Lighting, environment & background
    if (state.ambientLight) state.ambientLight.intensity = params.lightIntensity;
    if (state.directionalLight) state.directionalLight.intensity = params.lightIntensity;
    if (typeof params.envIntensity !== 'number') params.envIntensity = 1;
    applyEnvironment();
    applyPostProcessing();
    if (state.scene && state.scene.background) {
        state.scene.background.setHex(hexColorToInt(params.backgroundColor || '#000000'));
    }
}
