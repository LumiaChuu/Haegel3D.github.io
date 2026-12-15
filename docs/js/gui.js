// Panel kontrol lil-gui: semua folder pengaturan + tombol toggle.

import GUI from 'lil-gui';
import * as THREE from 'three';
import { state, getDefaultParams, updateGUIControls } from './state.js';
import { hexColorToInt, setPartsColor, setPartsVisible, forEachPartMaterial, getAllPartMeshes, changeShape, updateShadows, switchModel, LUMI_PALETTE } from './character.js';
import { changeTexture } from './textures.js';
import { applyEnvironment } from './environment.js';
import { applyPostProcessing } from './postprocessing.js';
import { exportGLTF } from './exporter.js';
import { savePreset, loadPreset, resetToDefaults, applyPreset } from './preset.js';
import { setTransformMode, setView, toggleShading, duplicateSelected, deleteSelected } from './editor.js';
import { undo, redo, pushHistory } from './history.js';

export function setupGUI() {
    const guiContainer = document.getElementById('gui-container');

    // Buat tombol toggle
    const toggleButton = document.createElement('button');
    toggleButton.id = 'toggle-gui';
    toggleButton.textContent = '⚙️ Buka Kontrol';
    // Klik yang mengikuti akhir drag harus diabaikan. Dipakai flag karena
    // stopPropagation tidak menghentikan listener lain di elemen yang sama.
    let suppressClick = false;
    toggleButton.addEventListener('click', () => {
        if (suppressClick) { suppressClick = false; return; }
        toggleGUI();
    });
    guiContainer.insertBefore(toggleButton, guiContainer.firstChild);

    // Panel bisa digeser ke posisi mana pun (sentuhan & mouse) agar tidak
    // menutupi karakter. Drag terdeteksi dari gerakan > 6px; klik biasa
    // tetap memicu toggle buka/tutup.
    let drag = null;
    toggleButton.addEventListener('pointerdown', (e) => {
        if (window.matchMedia('(max-width: 768px)').matches) return;
        suppressClick = false;
        const rect = guiContainer.getBoundingClientRect();
        drag = {
            startX: e.clientX, startY: e.clientY,
            left: rect.left, top: rect.top,
            moved: false, pointerId: e.pointerId
        };
        toggleButton.setPointerCapture(e.pointerId);
    });
    toggleButton.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
        if (!drag.moved) return;
        const w = guiContainer.offsetWidth;
        const h = guiContainer.offsetHeight;
        let left = drag.left + dx;
        let top = drag.top + dy;
        left = Math.max(0, Math.min(left, window.innerWidth - w));
        top = Math.max(0, Math.min(top, window.innerHeight - h));
        guiContainer.style.left = left + 'px';
        guiContainer.style.right = 'auto';
        guiContainer.style.top = top + 'px';
        guiContainer.style.bottom = 'auto';
        guiContainer.style.width = w + 'px';
    });
    toggleButton.addEventListener('pointerup', (e) => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        // Drag berakhir: abaikan klik berikutnya agar panel tidak ikut
        // tertutup/terbuka setelah digeser.
        if (drag.moved) suppressClick = true;
        drag = null;
    });
    toggleButton.addEventListener('pointercancel', () => { drag = null; });

    // Setup lil-gui di dalam #gui (bukan autoPlace ke body)
    state.gui = new GUI({ container: document.getElementById('gui'), title: 'Kontrol' });
    state.params = getDefaultParams();
    const params = state.params;

    // Model contoh: Blocky bawaan atau LUMI (dari character sheet)
    const modelFolder = state.gui.addFolder('Model Contoh');
    modelFolder.add(params, 'model', ['Blocky', 'LUMI']).name('Model').onChange((value) => {
        pushHistory();
        switchModel(value);
        if (value === 'LUMI') {
            params.color = LUMI_PALETTE.color;
            params.headColor = LUMI_PALETTE.headColor;
            params.armsColor = LUMI_PALETTE.armsColor;
            params.legsColor = LUMI_PALETTE.legsColor;
        }
        // Terapkan ulang params (warna, shadow, shading) ke model baru
        applyPreset();
        updateGUIControls();
        if (typeof state.onSelectionChange === 'function') state.onSelectionChange();
    });

    const transformFolder = state.gui.addFolder('Transform');
    transformFolder.add(params, 'scaleX', 0.1, 2).name('Scale X').onChange((value) => state.character.scale.x = value);
    transformFolder.add(params, 'scaleY', 0.1, 2).name('Scale Y').onChange((value) => state.character.scale.y = value);
    transformFolder.add(params, 'scaleZ', 0.1, 2).name('Scale Z').onChange((value) => state.character.scale.z = value);
    transformFolder.add(params, 'rotateX', 0, Math.PI * 2).name('Rotate X').onChange((value) => state.character.rotation.x = value);
    transformFolder.add(params, 'rotateY', 0, Math.PI * 2).name('Rotate Y').onChange((value) => state.character.rotation.y = value);
    transformFolder.add(params, 'rotateZ', 0, Math.PI * 2).name('Rotate Z').onChange((value) => state.character.rotation.z = value);
    transformFolder.add(params, 'positionX', -5, 5).name('Position X').onChange((value) => state.character.position.x = value);
    transformFolder.add(params, 'positionY', -5, 5).name('Position Y').onChange((value) => state.character.position.y = value);
    transformFolder.add(params, 'positionZ', -5, 5).name('Position Z').onChange((value) => state.character.position.z = value);

    const materialFolder = state.gui.addFolder('Material');
    // Color utama = badan. Mengubahnya juga menyelaraskan warna kepala/tangan/kaki.
    materialFolder.addColor(params, 'color').name('Color (Badan)').onChange((value) => {
        setPartsColor(['body'], value);
        params.headColor = value;
        params.armsColor = value;
        params.legsColor = value;
        // setPartsColor pada LUMI hanya mewarnai mesh tintable (kulit),
        // rambut/wajah/aksesori tetap seperti sheet.
        setPartsColor(['head', 'armLeft', 'armRight', 'legLeft', 'legRight'], value);
        updateGUIControls();
    });
    materialFolder.add(params, 'wireframe').name('Wireframe').onChange((value) => forEachPartMaterial((m) => m.wireframe = value));
    materialFolder.add(params, 'roughness', 0, 1).name('Roughness').onChange((value) => forEachPartMaterial((m) => m.roughness = value));
    materialFolder.add(params, 'metalness', 0, 1).name('Metalness').onChange((value) => forEachPartMaterial((m) => m.metalness = value));
    materialFolder.addColor(params, 'emissive').name('Emissive').onChange((value) => forEachPartMaterial((m) => m.emissive.setHex(hexColorToInt(value))));
    materialFolder.add(params, 'emissiveIntensity', 0, 3).name('Emissive Intensity').onChange((value) => forEachPartMaterial((m) => m.emissiveIntensity = value));
    materialFolder.add(params, 'texture', ['None', 'Wood', 'Metal', 'Brick']).name('Texture').onChange(changeTexture);

    const shapeFolder = state.gui.addFolder('Shape');
    shapeFolder.add(params, 'shape', ['Box', 'Sphere', 'Cone', 'Cylinder', 'Torus']).name('Shape (Badan)').onChange(changeShape);

    const bodyPartsFolder = state.gui.addFolder('Bagian Tubuh');
    bodyPartsFolder.add(params, 'showHead').name('Tampilkan Kepala').onChange((value) => setPartsVisible(['head'], value));
    bodyPartsFolder.add(params, 'showArms').name('Tampilkan Tangan').onChange((value) => setPartsVisible(['armLeft', 'armRight'], value));
    bodyPartsFolder.add(params, 'showLegs').name('Tampilkan Kaki').onChange((value) => setPartsVisible(['legLeft', 'legRight'], value));
    bodyPartsFolder.addColor(params, 'headColor').name('Warna Kepala').onChange((value) => setPartsColor(['head'], value));
    bodyPartsFolder.addColor(params, 'armsColor').name('Warna Tangan').onChange((value) => setPartsColor(['armLeft', 'armRight'], value));
    bodyPartsFolder.addColor(params, 'legsColor').name('Warna Kaki').onChange((value) => setPartsColor(['legLeft', 'legRight'], value));


    // Preset warna cepat untuk mempercepat kustomisasi karakter.
    const paletteFolder = state.gui.addFolder('Palet Warna Cepat');
    const applyPalette = (colors) => {
        pushHistory();
        params.color = colors.body;
        params.headColor = colors.head;
        params.armsColor = colors.arms;
        params.legsColor = colors.legs;
        setPartsColor(['body'], colors.body);
        setPartsColor(['head'], colors.head);
        setPartsColor(['armLeft', 'armRight'], colors.arms);
        setPartsColor(['legLeft', 'legRight'], colors.legs);
        updateGUIControls();
    };
    const palettes = {
        mint: { body: '#36c98b', head: '#f5c9a5', arms: '#36c98b', legs: '#246b55' },
        sunset: { body: '#ff8a65', head: '#ffd3a5', arms: '#f06292', legs: '#6c4b7e' },
        ocean: { body: '#2196c9', head: '#b8e3ef', arms: '#42b7a5', legs: '#244b78' },
        mono: { body: '#555b66', head: '#d9dde4', arms: '#858d9b', legs: '#303640' }
    };
    paletteFolder.add({ mint: () => applyPalette(palettes.mint) }, 'mint').name('Mint Fresh');
    paletteFolder.add({ sunset: () => applyPalette(palettes.sunset) }, 'sunset').name('Sunset');
    paletteFolder.add({ ocean: () => applyPalette(palettes.ocean) }, 'ocean').name('Ocean');
    paletteFolder.add({ mono: () => applyPalette(palettes.mono) }, 'mono').name('Monochrome');


    const lightingFolder = state.gui.addFolder('Lighting');
    lightingFolder.add(params, 'lightIntensity', 0, 2).name('Light Intensity').onChange((value) => {
        state.ambientLight.intensity = value;
        state.directionalLight.intensity = value;
    });
    lightingFolder.addColor(params, 'backgroundColor').name('Background Color').onChange((value) => {
        if (state.scene && state.scene.background) {
            state.scene.background.setHex(hexColorToInt(value));
        }
    });
    lightingFolder.add(params, 'environment', ['Studio', 'Sunset', 'Forest', 'None']).name('Environment (HDRI)').onChange(applyEnvironment);
    lightingFolder.add(params, 'envIntensity', 0, 2).name('Env Intensity').onChange((value) => {
        forEachPartMaterial((m) => m.envMapIntensity = value);
    });

    const effectsFolder = state.gui.addFolder('Effects');
    effectsFolder.add(params, 'autoRotate').name('Auto Rotate');
    effectsFolder.add(params, 'autoRotateSpeed', 0, 5).name('Rotation Speed');
    effectsFolder.add(params, 'idleAnimation').name('Idle Animation (Napas)');
    effectsFolder.add(params, 'idleSpeed', 0.1, 3).name('Idle Speed');
    effectsFolder.add(params, 'idleAmplitude', 0, 0.3).name('Idle Amplitude');
    effectsFolder.add(params, 'castShadow').name('Cast Shadow').onChange((value) => {
        getAllPartMeshes().forEach((mesh) => mesh.castShadow = value);
        updateShadows();
    });
    effectsFolder.add(params, 'receiveShadow').name('Receive Shadow').onChange((value) => {
        getAllPartMeshes().forEach((mesh) => mesh.receiveShadow = value);
        updateShadows();
    });

    const postFolder = state.gui.addFolder('Post-Processing');
    postFolder.add(params, 'postProcessing').name('Aktifkan Post-Processing');
    postFolder.add(params, 'bloom').name('Bloom').onChange(applyPostProcessing);
    postFolder.add(params, 'bloomStrength', 0, 3).name('Bloom Strength').onChange(applyPostProcessing);
    postFolder.add(params, 'bloomRadius', 0, 1).name('Bloom Radius').onChange(applyPostProcessing);
    postFolder.add(params, 'bloomThreshold', 0, 1).name('Bloom Threshold').onChange(applyPostProcessing);
    // NeutralToneMapping tidak ada di three r160 — hanya tampilkan bila tersedia
    const toneMappingOptions = ['None', 'ACES', 'Reinhard', 'Cineon'];
    if (THREE.NeutralToneMapping !== undefined) toneMappingOptions.push('Neutral');
    postFolder.add(params, 'toneMapping', toneMappingOptions).name('Tone Mapping').onChange(applyPostProcessing);
    postFolder.add(params, 'toneMappingExposure', 0, 2).name('Exposure').onChange(applyPostProcessing);

    // Tambahkan folder Export
    const exportFolder = state.gui.addFolder('Export');
    exportFolder.add({ exportGLTF }, 'exportGLTF').name('Export GLTF');

    // Tambahkan folder Preset
    const presetFolder = state.gui.addFolder('Preset');
    presetFolder.add({ savePreset }, 'savePreset').name('Simpan Preset');
    presetFolder.add({ loadPreset }, 'loadPreset').name('Muat Preset');
    presetFolder.add({ resetToDefaults }, 'resetToDefaults').name('Reset ke Default');

    // Folder Editor ala Blender (gizmo, sudut pandang, undo/redo)
    const editorFolder = state.gui.addFolder('Editor (Blender)');
    const modeObj = {
        translate: () => setTransformMode('translate'),
        rotate: () => setTransformMode('rotate'),
        scale: () => setTransformMode('scale')
    };
    editorFolder.add(modeObj, 'translate').name('Geser (G)');
    editorFolder.add(modeObj, 'rotate').name('Putar (R)');
    editorFolder.add(modeObj, 'scale').name('Skala (S)');
    const viewObj = {
        front: () => setView('front'),
        side: () => setView('side'),
        top: () => setView('top'),
        home: () => setView('home')
    };
    editorFolder.add(viewObj, 'front').name('Pandangan Depan (1)');
    editorFolder.add(viewObj, 'side').name('Pandangan Samping (3)');
    editorFolder.add(viewObj, 'top').name('Pandangan Atas (7)');
    editorFolder.add(viewObj, 'home').name('Frame Semua (Home)');
    editorFolder.add({ toggleShading }, 'toggleShading').name('Ganti Shading');
    editorFolder.add({ duplicateSelected }, 'duplicateSelected').name('Duplikat (Shift+D)');
    editorFolder.add({ deleteSelected }, 'deleteSelected').name('Hapus (Del)');
    editorFolder.add({ undo }, 'undo').name('Undo (Ctrl+Z)');
    editorFolder.add({ redo }, 'redo').name('Redo (Ctrl+Y)');

    // Sembunyikan GUI awalnya
    document.getElementById('gui').style.display = 'none';
}

export function updateGUIPosition() {
    const guiContainer = document.getElementById('gui-container');
    if (window.innerWidth <= 768) {
        guiContainer.style.width = 'auto';
        guiContainer.style.left = '8px';
        guiContainer.style.right = '8px';
    } else {
        guiContainer.style.width = 'auto';
        guiContainer.style.left = 'auto';
        guiContainer.style.right = '20px';
    }
}

export function toggleGUI() {
    const guiElement = document.getElementById('gui');
    const toggleButton = document.getElementById('toggle-gui');
    if (guiElement.style.display === 'none') {
        guiElement.style.display = 'block';
        toggleButton.textContent = '⚙️ Tutup Kontrol';
    } else {
        guiElement.style.display = 'none';
        toggleButton.textContent = '⚙️ Buka Kontrol';
    }
}
