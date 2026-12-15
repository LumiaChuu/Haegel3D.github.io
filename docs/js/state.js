// State global aplikasi & nilai default parameter.
// Modul ES: semua state disimpan dalam satu objek `state` yang di-share
// antar modul lewat import — tidak lagi memakai variabel global `let`.

export const state = {
    scene: null,
    camera: null,
    renderer: null,
    character: null,
    gui: null,
    ambientLight: null,
    directionalLight: null,
    controls: null,
    composer: null,
    bloomPass: null,
    params: null,
    environmentRenderTarget: null,
    // --- Fitur editor ala Blender (lihat editor.js) ---
    transformControls: null,   // gizmo geser/putar/skala
    selected: null,            // mesh terpilih (bagian tubuh / duplikat)
    selectionHelper: null,     // BoxHelper penanda seleksi
    groundPlane: null,         // lantai (untuk toggle grid)
    gridHelper: null,          // grid ala Blender
    axesHelper: null,          // sumbu X/Y/Z
    onSelectionChange: null,   // callback UI (outliner, panel transform)
    onHistoryChange: null,     // callback UI (status undo/redo)
    onCharacterReplaced: null  // callback saat model diganti (reset seleksi)
};

export const STORAGE_KEY = 'haegel3d-preset';

// Nilai default semua parameter (satu sumber kebenaran untuk init & reset)
export function getDefaultParams() {
    return {
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        color: '#2ecc71',
        rotateX: 0,
        rotateY: 0,
        rotateZ: 0,
        positionX: 0,
        positionY: 0,
        positionZ: 0,
        wireframe: false,
        shading: 'material',
        model: 'Blocky',
        shape: 'Box',
        roughness: 0.5,
        metalness: 0.5,
        emissive: '#000000',
        emissiveIntensity: 1,
        lightIntensity: 0.5,
        backgroundColor: '#000000',
        autoRotate: false,
        autoRotateSpeed: 1,
        texture: 'None',
        castShadow: false,
        receiveShadow: false,
        exportGLTF: false,
        idleAnimation: true,
        idleSpeed: 1,
        idleAmplitude: 0.08,
        showHead: true,
        showArms: true,
        showLegs: true,
        headColor: '#2ecc71',
        armsColor: '#2ecc71',
        legsColor: '#2ecc71',
        environment: 'Studio',
        envIntensity: 1,
        postProcessing: true,
        bloom: true,
        bloomStrength: 0.6,
        bloomRadius: 0.4,
        bloomThreshold: 0.6,
        toneMapping: 'ACES',
        toneMappingExposure: 1
    };
}

// Perbarui tampilan semua controller GUI agar cocok dengan nilai params
// saat ini (dipakai setelah load preset / reset / perubahan warna massal).
export function updateGUIControls() {
    if (!state.gui) return;
    // controllersRecursive() menjangkau controller di semua folder sekaligus
    // (lil-gui 0.19.2); fallback ke daftar root bila tidak tersedia.
    const controllers = (typeof state.gui.controllersRecursive === 'function')
        ? state.gui.controllersRecursive()
        : (state.gui.controllers || []);
    controllers.forEach((controller) => {
        if (controller && typeof controller.updateDisplay === 'function') {
            controller.updateDisplay();
        }
    });
}
