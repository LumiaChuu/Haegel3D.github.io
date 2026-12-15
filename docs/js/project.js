// Sistem proyek Haegel3D: file JSON, restore, dan autosave lokal.
import * as THREE from 'three';
import { state, getDefaultParams, updateGUIControls } from './state.js';
import { applyPreset } from './preset.js';

const AUTOSAVE_KEY = 'haegel3d-project-autosave-v1';
const PROJECT_FORMAT = 'haegel3d-project';
const PROJECT_VERSION = 1;
let autosaveTimer = null;
let lastAutosave = '';

function stableSerialize(data) {
    const stable = { ...data };
    delete stable.savedAt;
    return JSON.stringify(stable);
}

function createProjectData() {
    if (!state.character || !state.params) throw new Error('Scene belum siap.');
    const extras = state.character.children
        .filter((child) => child.userData && child.userData.isDuplicate)
        .map((child) => child.toJSON());
    return {
        format: PROJECT_FORMAT,
        version: PROJECT_VERSION,
        savedAt: new Date().toISOString(),
        params: { ...state.params },
        extras,
        camera: state.camera ? {
            position: state.camera.position.toArray(),
            target: state.controls ? state.controls.target.toArray() : [0, 0, 0]
        } : null
    };
}

function downloadJSON(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function saveProjectFile() {
    try {
        const data = createProjectData();
        downloadJSON(data, 'haegel3d-project.json');
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
        lastAutosave = stableSerialize(data);
        setProjectStatus('Proyek berhasil disimpan.');
    } catch (error) {
        console.error('Gagal menyimpan proyek:', error);
        setProjectStatus('Gagal menyimpan: ' + error.message);
    }
}

export async function openProjectFile(file) {
    try {
        if (!file || file.size > 15 * 1024 * 1024) {
            throw new Error('File tidak valid atau lebih besar dari 15 MB.');
        }
        const text = await file.text();
        const data = JSON.parse(text);
        restoreProjectData(data);
        const serialized = JSON.stringify(data);
        localStorage.setItem(AUTOSAVE_KEY, serialized);
        lastAutosave = stableSerialize(data);
        setProjectStatus('Proyek berhasil dibuka.');
    } catch (error) {
        console.error('Gagal membuka proyek:', error);
        setProjectStatus('Gagal membuka: ' + error.message);
        alert('Tidak dapat membuka proyek: ' + error.message);
    }
}

function restoreProjectData(data) {
    if (!data || data.format !== PROJECT_FORMAT || data.version !== PROJECT_VERSION) {
        throw new Error('Format atau versi proyek tidak didukung.');
    }
    if (!data.params || typeof data.params !== 'object' || Array.isArray(data.params)) {
        throw new Error('Data pengaturan proyek tidak valid.');
    }
    const defaults = getDefaultParams();
    const safeParams = {};
    Object.keys(defaults).forEach((key) => {
        const value = data.params[key];
        if (value !== undefined && typeof value === typeof defaults[key]) safeParams[key] = value;
    });
    Object.assign(state.params, defaults, safeParams);
    applyPreset();
    if (state.character) {
        [...state.character.children]
            .filter((child) => child.userData && child.userData.isDuplicate)
            .forEach((child) => {
                child.traverse((node) => {
                    if (node.isMesh) {
                        // Geometry duplikat berbagi referensi dengan mesh sumber;
                        // jangan dispose agar objek asli tetap bisa dirender.
                        if (node.material) {
                            const materials = Array.isArray(node.material) ? node.material : [node.material];
                            materials.forEach((material) => material.dispose());
                        }
                    }
                });
                state.character.remove(child);
            });
        const loader = new THREE.ObjectLoader();
        (Array.isArray(data.extras) ? data.extras : []).slice(0, 100).forEach((json) => {
            try {
                const object = loader.parse(json);
                object.userData = object.userData || {};
                object.userData.isDuplicate = true;
                state.character.add(object);
            } catch (error) {
                console.warn('Objek tambahan dilewati:', error);
            }
        });
    }
    if (data.camera && state.camera && Array.isArray(data.camera.position) &&
        data.camera.position.length === 3 && data.camera.position.every(Number.isFinite)) {
        state.camera.position.fromArray(data.camera.position);
        if (state.controls && Array.isArray(data.camera.target) &&
            data.camera.target.length === 3 && data.camera.target.every(Number.isFinite)) {
            state.controls.target.fromArray(data.camera.target);
            state.controls.update();
        }
    }
    updateGUIControls();
    if (typeof state.onSelectionChange === 'function') state.onSelectionChange();
}

export function startProjectAutosave() {
    if (autosaveTimer) clearInterval(autosaveTimer);
    try {
        const saved = localStorage.getItem(AUTOSAVE_KEY);
        if (saved) {
            const data = JSON.parse(saved);
            restoreProjectData(data);
            lastAutosave = stableSerialize(data);
            setProjectStatus('Autosave dipulihkan.');
        }
    } catch (error) {
        console.warn('Autosave Haegel3D tidak dapat dipulihkan:', error);
        setProjectStatus('Autosave tidak dapat dipulihkan.');
    }
    autosaveTimer = setInterval(() => {
        try {
            const data = createProjectData();
            const serialized = stableSerialize(data);
            if (serialized === lastAutosave) return;
            data.savedAt = new Date().toISOString();
            localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
            lastAutosave = serialized;
            setProjectStatus('Semua perubahan tersimpan otomatis.');
        } catch (error) {
            if (error.name === 'QuotaExceededError') {
                setProjectStatus('Penyimpanan penuh. Unduh proyek sebagai cadangan.');
            }
        }
    }, 3000);
}

function setProjectStatus(message) {
    const status = document.getElementById('editor-project-status');
    if (status) status.textContent = message;
}
