// Undo/redo ala Blender: snapshot params + daftar objek duplikat.
// Snapshot diambil SEBELUM perubahan (pushHistory), undo memulihkannya.

import { state } from './state.js';

const MAX_HISTORY = 50;
const pastStack = [];
const futureStack = [];

// Serialisasi kondisi editor saat ini (params + duplikat buatan pengguna).
// Bagian tubuh bawaan tidak perlu disimpan: posisinya selalu dari params.
function snapshot() {
    const extras = (state.character ? state.character.children : [])
        .filter((c) => c.userData && c.userData.isDuplicate)
        .map((c) => ({
            name: c.name,
            geometryType: c.geometry.type,
            geometryParams: c.geometry.parameters || {},
            position: c.position.toArray(),
            rotation: c.rotation.toArray(),
            scale: c.scale.toArray(),
            color: '#' + c.material.color.getHexString(),
            visible: c.visible
        }));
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
        editor.rebuildExtras(data.extras || []);
        editor.applyParamsToScene();
        if (typeof state.onSelectionChange === 'function') state.onSelectionChange();
    } catch (err) {
        console.error('Gagal memulihkan riwayat:', err);
    }
}
