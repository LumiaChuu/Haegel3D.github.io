// Export karakter (grup tubuh) sebagai file GLTF (.glb) via THREE.GLTFExporter.
// Hanya karakter yang diexport, bukan seluruh scene (tanpa lantai/lampu).

import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { state } from './state.js';

export async function exportGLTF() {
    try {
        if (!state.character) {
            alert('Karakter belum dibuat.');
            return;
        }
        const exporter = new GLTFExporter();
        // parseAsync mengembalikan ArrayBuffer saat binary: true (format .glb)
        const result = await exporter.parseAsync(state.character, { binary: true });
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'character.glb';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        // Revoke ditunda: revoke seketika bisa membatalkan unduhan di
        // beberapa browser sebelum data selesai dibaca.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
        console.error('Export error:', err);
        alert('Gagal mengexport GLTF: ' + err.message);
    }
}
