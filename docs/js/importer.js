// Import model 3D mandiri dalam format GLB atau GLTF.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

function normalizeModel(root) {
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    if (bounds.isEmpty()) throw new Error('File tidak berisi objek 3D yang dapat ditampilkan.');

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bounds.getSize(size);
    bounds.getCenter(center);
    const maxDimension = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
        throw new Error('Ukuran model tidak valid.');
    }

    // Bungkus model agar normalisasi tidak merusak transformasi node aslinya.
    const wrapper = new THREE.Group();
    wrapper.name = root.name || 'Model Impor';
    wrapper.add(root);
    wrapper.position.set(0, 0, 0);
    root.position.sub(center);
    const scale = 2.2 / maxDimension;
    root.scale.multiplyScalar(scale);
    root.position.y += size.y * scale * 0.5;
    wrapper.userData.isImportedModel = true;
    wrapper.updateMatrixWorld(true);
    return wrapper;
}

export function loadModelFile(file) {
    return new Promise((resolve, reject) => {
        if (!file) return reject(new Error('Pilih file model terlebih dahulu.'));
        if (file.size > MAX_FILE_SIZE) {
            return reject(new Error('Ukuran file melebihi batas 50 MB.'));
        }
        const extension = file.name.split('.').pop().toLowerCase();
        if (!['glb', 'gltf'].includes(extension)) {
            return reject(new Error('Format tidak didukung. Gunakan file .glb atau .gltf.'));
        }
        if (extension === 'gltf') {
            // File .gltf dengan resource eksternal memerlukan file pendamping.
            // Untuk pengalaman satu-file yang konsisten, gunakan GLB atau GLTF
            // dengan buffer/tekstur tertanam sebagai data URI.
        }

        const reader = new FileReader();
        reader.onerror = () => reject(new Error('File tidak dapat dibaca.'));
        reader.onload = () => {
            const loader = new GLTFLoader();
            loader.parse(
                reader.result,
                '',
                (gltf) => {
                    try {
                        const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
                        if (!root) throw new Error('Scene GLTF tidak ditemukan.');
                        resolve(normalizeModel(root));
                    } catch (error) {
                        reject(error);
                    }
                },
                (error) => reject(error instanceof Error ? error : new Error('Data GLTF tidak valid.'))
            );
        };
        reader.readAsArrayBuffer(file);
    });
}
