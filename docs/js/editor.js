// Editor ala Blender: gizmo transform (TransformControls), seleksi klik
// objek, outliner, panel "Item" (transform numerik), duplikat/hapus,
// sudut pandang cepat, wireframe, grid/sumbu, dan shortcut keyboard
// (G/R/S, X/Y/Z, Ctrl+Z/Y, Shift+D, Delete, Numpad 1/3/7, Home).

import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { state, updateGUIControls } from './state.js';
import { forEachPartMaterial, resetObjectTransform } from './character.js';
import { pushHistory, undo, redo } from './history.js';
import { applyPreset } from './preset.js';
import { saveProjectFile, openProjectFile } from './project.js';
import { loadModelFile } from './importer.js';

const PART_LABELS = {
    body: 'Badan', head: 'Kepala', armLeft: 'Tangan Kiri',
    armRight: 'Tangan Kanan', legLeft: 'Kaki Kiri', legRight: 'Kaki Kanan',
    skirt: 'Rok'
};
const PART_KEYS = ['body', 'head', 'armLeft', 'armRight', 'legLeft', 'legRight', 'skirt'];
const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

let raycaster = null;
let pointerDownPos = null;
let outlinerEl = null;
let itemPanelEl = null;
let undoBtnEl = null;
let redoBtnEl = null;
let modeLabelEl = null;

// ---------------------------------------------------------------- setup

export function setupEditor() {
    if (!state.scene || !state.camera || !state.renderer || !state.character) return;

    // Gizmo transform; di r160 gizmo adalah Object3D biasa yang ditambahkan
    // langsung ke scene (getHelper() baru ada di r169+).
    const tc = new TransformControls(state.camera, state.renderer.domElement);
    tc.setSize(0.9);
    tc.addEventListener('mouseDown', () => {
        if (state.controls) state.controls.enabled = false;
        pushHistory();
    });
    tc.addEventListener('mouseUp', () => {
        if (state.controls) state.controls.enabled = true;
        syncParamsFromCharacter();
        refreshItemPanel();
    });
    tc.addEventListener('objectChange', () => {
        syncParamsFromCharacter();
        refreshItemPanel();
    });
    state.scene.add(tc);
    state.transformControls = tc;

    // Penanda seleksi (kotak oranye ala Blender)
    state.selectionHelper = new THREE.BoxHelper(state.character, 0xff9800);
    state.selectionHelper.visible = false;
    state.scene.add(state.selectionHelper);

    raycaster = new THREE.Raycaster();

    const canvas = state.renderer.domElement;
    let skipNextPick = false;
    canvas.addEventListener('pointerdown', (e) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
        // Pointerdown yang mengenai handle gizmo tidak boleh memilih ulang
        // objek (bisa membatalkan seleksi di tengah drag gizmo).
        skipNextPick = !!(state.transformControls && state.transformControls.axis);
    });
    canvas.addEventListener('pointerup', (e) => {
        if (!pointerDownPos) return;
        const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        pointerDownPos = null;
        // Klik (bukan drag orbit/gizmo) pada objek = memilih; klik ruang kosong = batal pilih
        if (moved <= 6 && !skipNextPick) pick(e);
        skipNextPick = false;
    });

    buildEditorUI();
    refreshOutliner();
    refreshItemPanel();
    window.addEventListener('keydown', onKeyDown);
}

// ---------------------------------------------------------------- seleksi

function partNameOf(mesh) {
    if (!mesh || !state.character) return null;
    const parts = state.character.userData.parts || {};
    for (const key of PART_KEYS) {
        if (parts[key] === mesh) return key;
    }
    // Mesh di dalam grup bagian (model LUMI): naik ke induk bagian tubuhnya
    let node = mesh.parent;
    while (node && node !== state.character) {
        for (const key of PART_KEYS) {
            if (parts[key] === node) return key;
        }
        node = node.parent;
    }
    return null;
}

// Objek yang benar-benar dikontrol gizmo: grup bagian untuk LUMI,
// mesh itu sendiri untuk Blocky/duplikat.
function selectableOf(mesh) {
    if (!mesh) return null;
    const part = partNameOf(mesh);
    if (part && state.character.userData.parts[part] !== mesh) {
        return state.character.userData.parts[part];
    }
    return mesh;
}

function isEffectivelyVisible(obj) {
    let node = obj;
    while (node) {
        if (!node.visible) return false;
        node = node.parent;
    }
    return true;
}

export function labelOf(mesh) {
    if (!mesh) return '';
    const part = partNameOf(mesh);
    if (part) return PART_LABELS[part];
    return mesh.name || 'Objek';
}

// Nama tampilan grup bagian untuk outliner (LUMI memakai nama grupnya)
function partDisplayName(key, obj) {
    if (obj && obj.name) return obj.name;
    return PART_LABELS[key] || key;
}

function pick(event) {
    const canvas = state.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, state.camera);
    // Raycaster rekursif agar mesh di dalam grup LUMI bisa diklik;
    // saring yang benar-benar terlihat (termasuk induknya).
    const hits = raycaster.intersectObjects(state.character.children, true)
        .filter((h) => isEffectivelyVisible(h.object));
    if (hits.length > 0) {
        selectObject(selectableOf(hits[0].object));
    } else {
        selectObject(null);
    }
}

export function selectObject(mesh) {
    state.selected = mesh;
    const tc = state.transformControls;
    if (mesh && tc) {
        tc.attach(mesh);
        tc.visible = true;
    } else if (tc) {
        tc.detach();
    }
    const helper = state.selectionHelper;
    if (helper) {
        if (mesh) {
            helper.setFromObject(mesh);
            helper.visible = true;
        } else {
            helper.visible = false;
        }
    }
    refreshOutliner();
    refreshItemPanel();
    if (typeof state.onSelectionChange === 'function') state.onSelectionChange();
}

export function getSelected() {
    return state.selected;
}

// ---------------------------------------------------------------- mode & aksi

export function setTransformMode(mode) {
    if (state.transformControls) state.transformControls.setMode(mode);
    if (modeLabelEl) {
        modeLabelEl.textContent = mode === 'translate' ? 'Mode: Geser (G)'
            : mode === 'rotate' ? 'Mode: Putar (R)'
            : 'Mode: Skala (S)';
    }
    document.querySelectorAll('.editor-mode-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });
}

export function duplicateSelected() {
    const src = state.selected;
    if (!src) return;
    pushHistory();
    const part = partNameOf(src);
    const clone = src.clone(true);
    clone.name = (part ? PART_LABELS[part] : (src.name || 'Objek')) + ' Duplikat';
    clone.userData.isDuplicate = true;
    if (part) clone.userData.sourcePart = part;
    clone.position.copy(src.position);
    clone.position.x += 0.6;
    clone.position.y += 0.3;
    clone.rotation.copy(src.rotation);
    clone.scale.copy(src.scale);
    // Material baru agar warna duplikat bisa diatur sendiri.
    // Geometry sengaja dibagi dengan aslinya (dispose ditangani history
    // dengan hati-hati); untuk grup, kloning tiap material mesh.
    clone.traverse((obj) => {
        if (obj.isMesh && obj.material) obj.material = obj.material.clone();
    });
    state.character.add(clone);
    selectObject(clone);
}

export function deleteSelected() {
    const target = state.selected;
    if (!target) return;
    const part = partNameOf(target);
    if (part) {
        // Bagian tubuh bawaan: sembunyikan (tetap bisa ditampilkan lagi
        // lewat folder "Bagian Tubuh") — bukan dihapus permanen.
        pushHistory();
        target.visible = false;
        if (state.params) {
            if (part === 'head') state.params.showHead = false;
            if (part === 'armLeft' || part === 'armRight') state.params.showArms = false;
            if (part === 'legLeft' || part === 'legRight') state.params.showLegs = false;
        }
        updateGUIControls();
        selectObject(null);
        return;
    }
    if (target.userData && target.userData.isDuplicate) {
        pushHistory();
        // Hanya material hasil kloning yang dibuang; geometry dibagi
        // dengan objek asli sehingga tidak ikut di-dispose.
        target.traverse((obj) => {
            if (obj.isMesh && obj.material) obj.material.dispose();
        });
        state.character.remove(target);
        selectObject(null);
    }
}

export function resetSelectedTransform() {
    const target = state.selected;
    if (!target) return;
    pushHistory();
    // Grup LUMI punya posisi awal sendiri (origin bahu/leher/dll);
    // hanya objek tanpa posisi awal yang direset ke nol.
    if (!resetObjectTransform(target)) {
        target.position.set(0, 0, 0);
        target.rotation.set(0, 0, 0);
        target.scale.set(1, 1, 1);
    }
    if (partNameOf(target) === 'body' && state.params) {
        state.params.positionX = 0; state.params.positionY = 0; state.params.positionZ = 0;
        state.params.rotateX = 0; state.params.rotateY = 0; state.params.rotateZ = 0;
        state.params.scaleX = 1; state.params.scaleY = 1; state.params.scaleZ = 1;
        updateGUIControls();
    }
    refreshItemPanel();
}

// Sudut pandang kamera ala Blender: 1=Depan, 3=Samping, 7=Atas, Home=frame semua
export function setView(view) {
    if (!state.camera || !state.controls) return;
    const dist = state.camera.position.distanceTo(state.controls.target) || 4;
    const target = state.controls.target.clone();
    let dir;
    if (view === 'front') dir = new THREE.Vector3(0, 0, 1);
    else if (view === 'side') dir = new THREE.Vector3(1, 0, 0);
    else if (view === 'top') dir = new THREE.Vector3(0, 1, 0.0001);
    else if (view === 'home') {
        state.camera.position.set(0, 0, dist);
        state.controls.target.set(0, 0, 0);
        state.controls.update();
        return;
    } else return;
    state.camera.position.copy(target).add(dir.multiplyScalar(dist));
    state.controls.update();
}

export function toggleWireframe() {
    if (!state.params) return;
    state.params.wireframe = !state.params.wireframe;
    forEachPartMaterial((m) => m.wireframe = state.params.wireframe);
    updateGUIControls();
}

export function toggleGrid() {
    if (state.gridHelper) state.gridHelper.visible = !state.gridHelper.visible;
    if (state.axesHelper) state.axesHelper.visible = !state.axesHelper.visible;
    if (state.groundPlane) state.groundPlane.visible = !(state.gridHelper && state.gridHelper.visible);
}

export function applyShading(mode) {
    if (!state.params) return;
    state.params.shading = mode;
    const isWire = mode === 'wireframe';
    state.params.wireframe = isWire;
    const env = (mode === 'solid') ? 0
        : ((typeof state.params.envIntensity === 'number') ? state.params.envIntensity : 1);
    forEachPartMaterial((m) => {
        m.wireframe = isWire;
        m.envMapIntensity = env;
        m.needsUpdate = true;
    });
    updateGUIControls();
}

export function toggleShading() {
    // Siklus ala Blender: Material -> Wireframe -> Solid
    if (!state.params) return;
    const order = ['material', 'wireframe', 'solid'];
    const current = state.params.shading || 'material';
    applyShading(order[(order.indexOf(current) + 1) % order.length]);
}

// ---------------------------------------------------------------- params sync

// Gizmo pada grup karakter (target "Karakter") menulis balik ke params GUI.
function syncParamsFromCharacter() {
    const target = state.transformControls ? state.transformControls.object : null;
    if (!target || target !== state.character || !state.params) return;
    const p = state.params;
    p.positionX = target.position.x;
    p.positionY = target.position.y;
    p.positionZ = target.position.z;
    p.rotateX = target.rotation.x;
    p.rotateY = target.rotation.y;
    p.rotateZ = target.rotation.z;
    p.scaleX = target.scale.x;
    p.scaleY = target.scale.y;
    p.scaleZ = target.scale.z;
    updateGUIControls();
}

// Dipakai history.restore(): terapkan params ke scene + GUI + panel Item.
export function applyParamsToScene() {
    applyPreset({ fromHistory: true });
    updateGUIControls();
    refreshItemPanel();
    refreshOutliner();
}

// Bangun ulang objek duplikat dari snapshot history.
export function rebuildExtras(extras) {
    if (!state.character) return;
    [...state.character.children]
        .filter((c) => c.userData && c.userData.isDuplicate)
        .forEach((c) => {
            // Material duplikat adalah hasil kloning — aman dibuang.
            // Geometry tetap dipakai objek asli, jangan di-dispose.
            c.traverse((obj) => {
                if (obj.isMesh && obj.material) obj.material.dispose();
            });
            state.character.remove(c);
        });
    selectObject(null);
    extras.forEach((data) => {
        const node = buildFromSnapshot(data);
        if (node) state.character.add(node);
    });
}

// Rekonstruksi satu node duplikat (mesh tunggal atau grup LUMI) dari
// data snapshot history.js. Geometry dibuat baru khusus hasil restore.
function buildFromSnapshot(data) {
    if (!data) return null;
    if (data.isGroup) {
        const group = new THREE.Group();
        group.name = data.name;
        (data.children || []).forEach((childData) => {
            const child = buildFromSnapshot(childData);
            if (child) group.add(child);
        });
        group.position.fromArray(data.position);
        group.rotation.fromArray(data.rotation);
        group.scale.fromArray(data.scale);
        group.visible = data.visible !== false;
        group.userData.isDuplicate = true;
        return group;
    }
    let geo;
    try {
        if (data.geometryType === 'ExtrudeGeometry' && data.geometryParams && data.geometryParams.shapePoints) {
            const shape = new THREE.Shape();
            data.geometryParams.shapePoints.forEach((p, i) => {
                if (i === 0) shape.moveTo(p.x, p.y); else shape.lineTo(p.x, p.y);
            });
            shape.closePath();
            geo = new THREE.ExtrudeGeometry(shape, data.geometryParams.options || { depth: 0.03 });
        } else if (data.geometryType === 'TubeGeometry' && data.geometryParams && data.geometryParams.curvePoints) {
            const curve = new THREE.CatmullRomCurve3(
                data.geometryParams.curvePoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
            );
            geo = new THREE.TubeGeometry(curve, 24, data.geometryParams.radius || 0.05, 10, false);
        } else {
            geo = new THREE[data.geometryType](data.geometryParams);
        }
    } catch (err) {
        return null;
    }
    const mat = new THREE.MeshStandardMaterial({ color: data.color });
    if (data.materialProps) {
        if (data.materialProps.roughness !== undefined) mat.roughness = data.materialProps.roughness;
        if (data.materialProps.metalness !== undefined) mat.metalness = data.materialProps.metalness;
        if (data.materialProps.transparent) mat.transparent = true;
        if (data.materialProps.opacity !== undefined) mat.opacity = data.materialProps.opacity;
        if (data.materialProps.flatShading) mat.flatShading = true;
        if (data.materialProps.emissive) mat.emissive.set(data.materialProps.emissive);
        if (data.materialProps.emissiveIntensity !== undefined) mat.emissiveIntensity = data.materialProps.emissiveIntensity;
        if (data.materialProps.wireframe) mat.wireframe = true;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = data.name;
    mesh.userData.isDuplicate = true;
    if (data.noTint) mesh.userData.noTint = true;
    if (data.noTexture) mesh.userData.noTexture = true;
    if (data.noShadow) mesh.userData.noShadow = true;
    mesh.castShadow = !data.noShadow;
    mesh.receiveShadow = !data.noShadow;
    mesh.position.fromArray(data.position);
    mesh.rotation.fromArray(data.rotation);
    mesh.scale.fromArray(data.scale);
    mesh.visible = data.visible !== false;
    return mesh;
}

// ---------------------------------------------------------------- UI panel

function buildEditorUI() {
    const container = document.getElementById('container');
    if (!container) return;

    const panel = document.createElement('div');
    panel.id = 'editor-panel';
    panel.innerHTML =
        '<div class="editor-section">' +
            '<div class="editor-title">Outliner</div>' +
            '<div id="outliner"></div>' +
            '<div class="editor-row editor-import-actions">' +
                '<button type="button" class="editor-btn" id="editor-import-model">Import GLB / GLTF</button>' +
            '</div>' +
            '<div class="editor-import-hint">Model impor akan ditambahkan sebagai objek baru. GLTF harus menyertakan aset di dalam file; GLB paling disarankan.</div>' +
            '<input type="file" id="editor-model-file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" hidden>' +
        '</div>' +
        '<div class="editor-section">' +
            '<div class="editor-title">Transform <span id="editor-mode-label">Mode: Geser (G)</span></div>' +
            '<div class="editor-row editor-modes">' +
                '<button type="button" class="editor-btn editor-mode-btn active" data-mode="translate">Geser</button>' +
                '<button type="button" class="editor-btn editor-mode-btn" data-mode="rotate">Putar</button>' +
                '<button type="button" class="editor-btn editor-mode-btn" data-mode="scale">Skala</button>' +
            '</div>' +
            '<div id="item-panel"></div>' +
            '<div class="editor-row">' +
                '<button type="button" class="editor-btn" id="editor-duplicate">Duplikat</button>' +
                '<button type="button" class="editor-btn" id="editor-delete">Hapus</button>' +
                '<button type="button" class="editor-btn" id="editor-reset-transform">Reset Transform</button>' +
            '</div>' +
        '</div>' +
        '<div class="editor-section">' +
            '<div class="editor-title">Tampilan</div>' +
            '<div class="editor-row">' +
                '<button type="button" class="editor-btn" id="editor-view-front">Depan</button>' +
                '<button type="button" class="editor-btn" id="editor-view-side">Samping</button>' +
                '<button type="button" class="editor-btn" id="editor-view-top">Atas</button>' +
                '<button type="button" class="editor-btn" id="editor-view-home">Frame</button>' +
            '</div>' +
            '<div class="editor-row">' +
                '<button type="button" class="editor-btn" id="editor-wireframe">Wireframe</button>' +
                '<button type="button" class="editor-btn" id="editor-grid">Grid</button>' +
                '<button type="button" class="editor-btn" id="editor-shading">Shading</button>' +
            '</div>' +
            '<div class="editor-row">' +
                '<button type="button" class="editor-btn" id="editor-undo">Undo</button>' +
                '<button type="button" class="editor-btn" id="editor-redo">Redo</button>' +
            '</div>' +
            '<div class="editor-title">Proyek</div>' +
            '<div class="editor-row editor-project-actions">' +
                '<button type="button" class="editor-btn" id="editor-save-project">Simpan Proyek</button>' +
                '<button type="button" class="editor-btn" id="editor-open-project">Buka Proyek</button>' +
            '</div>' +
            '<div class="editor-project-status" id="editor-project-status" aria-live="polite">Autosave aktif</div>' +
            '<input type="file" id="editor-project-file" accept=".json,.haegel3d,application/json" hidden>' +
            '<div class="editor-hint">Geser: G · Putar: R · Skala: S · Sumbu: X/Y/Z<br>' +
                'Duplikat: Shift+D · Hapus: Del · Undo: Ctrl+Z · Redo: Ctrl+Y<br>' +
                'Depan: 1 · Samping: 3 · Atas: 7 · Frame: Home</div>' +
        '</div>';

    const editorTabs = document.createElement('div');
    editorTabs.className = 'editor-tabs';
    editorTabs.setAttribute('role', 'tablist');
    const sectionKeys = ['outliner', 'transform', 'view'];
    const sectionLabels = ['Objek', 'Transform', 'Tampilan'];
    const editorSections = [...panel.querySelectorAll('.editor-section')];
    editorSections.forEach((section, index) => {
        section.dataset.editorSection = sectionKeys[index];
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'editor-tab' + (index === 0 ? ' active' : '');
        tab.textContent = sectionLabels[index];
        tab.dataset.editorTab = sectionKeys[index];
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
        tab.addEventListener('click', () => {
            editorTabs.querySelectorAll('.editor-tab').forEach((button) => {
                const active = button === tab;
                button.classList.toggle('active', active);
                button.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            editorSections.forEach((item) => {
                item.classList.toggle('mobile-active', item === section);
            });
        });
        editorTabs.appendChild(tab);
        section.classList.toggle('mobile-active', index === 0);
    });
    panel.insertBefore(editorTabs, panel.firstChild);

    container.appendChild(panel);

    outlinerEl = panel.querySelector('#outliner');
    itemPanelEl = panel.querySelector('#item-panel');
    modeLabelEl = panel.querySelector('#editor-mode-label');
    undoBtnEl = panel.querySelector('#editor-undo');
    redoBtnEl = panel.querySelector('#editor-redo');

    panel.querySelectorAll('.editor-mode-btn').forEach((btn) => {
        btn.addEventListener('click', () => setTransformMode(btn.dataset.mode));
    });
    panel.querySelector('#editor-import-model').addEventListener('click', () => {
        panel.querySelector('#editor-model-file').click();
    });
    panel.querySelector('#editor-model-file').addEventListener('change', async (event) => {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        const button = panel.querySelector('#editor-import-model');
        button.disabled = true;
        button.textContent = 'Mengimpor...';
        try {
            const imported = await loadModelFile(file);
            pushHistory();
            imported.userData.isDuplicate = true;
            imported.userData.isImportedModel = true;
            state.character.add(imported);
            selectObject(imported);
            refreshOutliner();
        } catch (error) {
            console.error('Import model gagal:', error);
            alert('Gagal mengimpor model: ' + error.message);
        } finally {
            button.disabled = false;
            button.textContent = 'Import GLB / GLTF';
            event.target.value = '';
        }
    });
    panel.querySelector('#editor-duplicate').addEventListener('click', duplicateSelected);
    panel.querySelector('#editor-delete').addEventListener('click', deleteSelected);
    panel.querySelector('#editor-reset-transform').addEventListener('click', resetSelectedTransform);
    panel.querySelector('#editor-view-front').addEventListener('click', () => setView('front'));
    panel.querySelector('#editor-view-side').addEventListener('click', () => setView('side'));
    panel.querySelector('#editor-view-top').addEventListener('click', () => setView('top'));
    panel.querySelector('#editor-view-home').addEventListener('click', () => setView('home'));
    panel.querySelector('#editor-wireframe').addEventListener('click', toggleWireframe);
    panel.querySelector('#editor-grid').addEventListener('click', toggleGrid);
    panel.querySelector('#editor-shading').addEventListener('click', toggleShading);
    undoBtnEl.addEventListener('click', undo);
    redoBtnEl.addEventListener('click', redo);
    panel.querySelector('#editor-save-project').addEventListener('click', saveProjectFile);
    panel.querySelector('#editor-open-project').addEventListener('click', () => {
        panel.querySelector('#editor-project-file').click();
    });
    panel.querySelector('#editor-project-file').addEventListener('change', (event) => {
        const file = event.target.files && event.target.files[0];
        if (file) openProjectFile(file);
        event.target.value = '';
    });

    state.onSelectionChange = () => {
        refreshOutliner();
        refreshItemPanel();
    };
    // Dipanggil character.switchModel(): seleksi lama menunjuk objek
    // yang sudah dibuang dari scene, jadi kosongkan dulu.
    state.onCharacterReplaced = () => {
        selectObject(null);
    };
    state.onHistoryChange = (canU, canR) => {
        if (undoBtnEl) undoBtnEl.disabled = !canU;
        if (redoBtnEl) redoBtnEl.disabled = !canR;
    };
    state.onHistoryChange(false, false);
}

export function refreshOutliner() {
    if (!outlinerEl || !state.character) return;
    const parts = state.character.userData.parts || {};
    let html = '';
    PART_KEYS.forEach((key) => {
        const mesh = parts[key];
        if (!mesh) return;
        const isSel = state.selected === mesh;
        const hidden = !mesh.visible;
        html += '<div class="outliner-item' + (isSel ? ' selected' : '') + '" data-part="' + key + '">' +
            '<span class="outliner-name">' + partDisplayName(key, mesh) + '</span>' +
            '<button type="button" class="outliner-eye" data-eye="' + key + '" title="Tampilkan/sembunyikan">' +
            (hidden ? '🙈' : '👁️') + '</button></div>';
    });
    state.character.children
        .filter((c) => c.userData && c.userData.isDuplicate)
        .forEach((c) => {
            const isSel = state.selected === c;
            const idx = state.character.children.indexOf(c);
            html += '<div class="outliner-item' + (isSel ? ' selected' : '') + '" data-index="' + idx + '">' +
                '<span class="outliner-name">' + (c.name || 'Objek') + '</span>' +
                '<button type="button" class="outliner-eye" data-eye-index="' + idx + '" title="Tampilkan/sembunyikan">' +
                (c.visible ? '👁️' : '🙈') + '</button></div>';
        });
    outlinerEl.innerHTML = html;

    outlinerEl.querySelectorAll('.outliner-item').forEach((el) => {
        el.addEventListener('click', (e) => {
            if (e.target.classList.contains('outliner-eye')) return;
            if (el.dataset.part) selectObject(parts[el.dataset.part]);
            else if (el.dataset.index !== undefined) {
                selectObject(state.character.children[Number(el.dataset.index)]);
            }
        });
    });
    outlinerEl.querySelectorAll('.outliner-eye').forEach((btn) => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            pushHistory();
            if (btn.dataset.eye) {
                const mesh = parts[btn.dataset.eye];
                if (mesh) mesh.visible = !mesh.visible;
            } else if (btn.dataset.eyeIndex !== undefined) {
                const mesh = state.character.children[Number(btn.dataset.eyeIndex)];
                if (mesh) mesh.visible = !mesh.visible;
            }
            refreshOutliner();
        });
    });
}

function refreshItemPanel() {
    if (!itemPanelEl) return;
    const target = state.transformControls ? state.transformControls.object : null;
    if (!target) {
        itemPanelEl.innerHTML = '<div class="editor-empty">Belum ada objek terpilih.<br>Klik objek di viewport atau di Outliner.</div>';
        return;
    }
    const p = target.position;
    const r = target.rotation;
    const s = target.scale;
    const fmt = (v) => (Math.round(v * 100) / 100).toFixed(2);
    const row = (label, axis, value, step) =>
        '<label class="item-row"><span>' + label + '</span>' +
        '<input type="number" data-axis="' + axis + '" value="' + fmt(value) + '" step="' + step + '"></label>';
    itemPanelEl.innerHTML =
        '<div class="item-group">Lokasi</div>' +
        row('X', 'pos-x', p.x, 0.1) + row('Y', 'pos-y', p.y, 0.1) + row('Z', 'pos-z', p.z, 0.1) +
        '<div class="item-group">Rotasi (°)</div>' +
        row('X', 'rot-x', r.x * DEG, 5) + row('Y', 'rot-y', r.y * DEG, 5) + row('Z', 'rot-z', r.z * DEG, 5) +
        '<div class="item-group">Skala</div>' +
        row('X', 'scl-x', s.x, 0.1) + row('Y', 'scl-y', s.y, 0.1) + row('Z', 'scl-z', s.z, 0.1);

    itemPanelEl.querySelectorAll('input').forEach((input) => {
        input.addEventListener('change', () => {
            const value = parseFloat(input.value);
            if (Number.isNaN(value)) { refreshItemPanel(); return; }
            pushHistory();
            const [group, axis] = input.dataset.axis.split('-');
            if (group === 'pos') target.position[axis] = value;
            else if (group === 'rot') target.rotation[axis] = value * RAD;
            else if (group === 'scl') target.scale[axis] = Math.max(0.01, value);
            syncParamsFromCharacter();
            refreshItemPanel();
        });
    });
}

// ---------------------------------------------------------------- keyboard

function isTypingTarget(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

function onKeyDown(e) {
    if (isTypingTarget(e)) return;
    const key = e.key;
    if ((e.ctrlKey || e.metaKey) && key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if ((e.ctrlKey || e.metaKey) && (key.toLowerCase() === 'y' || (e.shiftKey && key.toLowerCase() === 'z'))) {
        e.preventDefault(); redo(); return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (key.toLowerCase()) {
        case 'g': setTransformMode('translate'); break;
        case 'r': setTransformMode('rotate'); break;
        case 's': setTransformMode('scale'); break;
        case 'x': if (state.transformControls) state.transformControls.showX = !state.transformControls.showX; break;
        case 'y': if (state.transformControls) state.transformControls.showY = !state.transformControls.showY; break;
        case 'z': if (state.transformControls) state.transformControls.showZ = !state.transformControls.showZ; break;
        case 'd':
            if (e.shiftKey) duplicateSelected();
            break;
        case 'delete':
        case 'backspace':
            e.preventDefault();
            deleteSelected();
            break;
        case '1': setView('front'); break;
        case '3': setView('side'); break;
        case '7': setView('top'); break;
        case 'home': setView('home'); break;
        case 'escape': selectObject(null); break;
    }
}
