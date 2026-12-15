// Undo/redo ala Blender: snapshot params + daftar objek duplikat.
// Snapshot diambil SEBELUM perubahan (pushHistory), undo memulihkannya.

import { state } from './state.js';

const MAX_HISTORY = 50;
const pastStack = [];
const futureStack = [];

// Serialisasi rekursif satu node duplikat (mesh atau grup LUMI).
function serializeNode(node) {
    const base = {
        name: node.name,
        position: node.position.toArray(),
        rotation: node.rotation.toArray(),
        scale: node.scale.toArray(),
        visible: node.visible
    };
    if (node.isGroup) {
        base.isGroup = true;
        base.children = node.children.map(serializeNode);
        return base;
    }
    const geo = node.geometry || {};
    const params = { ...(geo.parameters || {}) };
    // Geometry khusus LUMI tidak punya parameters yang bisa dibangun
    // ulang langsung — simpan data pembentuknya secara eksplisit.
    if (geo.type === 'ExtrudeGeometry' && geo.userData && geo.userData.shapePoints) {
        params.shapePoints = geo.userData.shapePoints;
        params.options = { depth: 0.035, bevelEnabled: false };
    } else if (geo.type === 'TubeGeometry' && geo.parameters && geo.parameters.path) {
        const path = geo.parameters.path;
        if (path && path.points) {
            params.curvePoints = path.points.map((p) => [p.x, p.y, p.z]);
            params.radius = geo.parameters.radius;
        }
    }
    const m = node.material;
    base.geometryType = geo.type;
    base.geometryParams = params;
    base.color = m && m.color ? '#' + m.color.getHexString() : '#ffffff';
    base.noTint = !!node.userData.noTint;
    base.noTexture = !!node.userData.noTexture;
    base.noShadow = !!node.userData.noShadow;
    if (m) {
        base.materialProps = {
            roughness: m.roughness,
            metalness: m.metalness,
            transparent: m.transparent,
            opacity: m.opacity,
            flatShading: m.flatShading,
            emissive: m.emissive ? '#' + m.emissive.getHexString() : null,
            emissiveIntensity: m.emissiveIntensity,
            wireframe: m.wireframe
        };
    }
    return base;
}

// Serialisasi kondisi editor saat ini (params + duplikat buatan pengguna).
// Bagian tubuh bawaan tidak perlu disimpan: posisinya selalu dari params.
function snapshot() {
    const extras = (state.character ? state.character.children : [])
        .filter((c) => c.userData && c.userData.isDuplicate)
        .map(serializeNode);
    return JSON.stringify({ params: state.params, extras });
}

function notify() {
    if (typeof state.onHistoryChange === 'function') {
        state.onHistoryChange(canUndo(), canRedo());
    }
}

export function canUndo() { return pastStack.length > 0; }
export function canRedo() { return futureStack.length > 0; }

// Panggil SEBELUM melakukan perubahan yang ingin bisa di-undo.
export function pushHistory() {
    if (!state.params || !state.character) return;
    pastStack.push(snapshot());
    if (pastStack.length > MAX_HISTORY) pastStack.shift();
    futureStack.length = 0;
    notify();
}

export function undo() {
    if (!canUndo()) return;
    futureStack.push(snapshot());
    restore(pastStack.pop());
    notify();
}

export function redo() {
    if (!canRedo()) return;
    pastStack.push(snapshot());
    restore(futureStack.pop());
    notify();
}

// Pulihkan snapshot: kembalikan params, lalu bangun ulang duplikat.
// Import dilakukan dinamis untuk menghindari siklus modul
// (editor.js mengimpor history.js untuk pushHistory).
async function restore(json) {
    try {
        const data = JSON.parse(json);
        Object.assign(state.params, data.params);
        const editor = await import('./editor.js');
        // Model (Blocky/LUMI) dipulihkan lebih dulu lewat applyPreset,
        // baru duplikat dibangun ulang di atas model yang benar.
        editor.applyParamsToScene();
        editor.rebuildExtras(data.extras || []);
        if (typeof state.onSelectionChange === 'function') state.onSelectionChange();
    } catch (err) {
        console.error('Gagal memulihkan riwayat:', err);
    }
}
