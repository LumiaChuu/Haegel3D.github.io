// Inisialisasi scene Three.js, loop animasi, dan penanganan resize.

import * as THREE from 'three';
import { getDeviceProfile } from './performance.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { state, STORAGE_KEY, getDefaultParams } from './state.js';
import { createCharacter } from './character.js';
import { setupGUI, updateGUIPosition } from './gui.js';
import { setupPostProcessing } from './postprocessing.js';
import { applyPreset } from './preset.js';
import { setupEditor } from './editor.js';

export function init() {
    state.performanceProfile = getDeviceProfile();
    state.scene = new THREE.Scene();

    // Ukuran canvas mengikuti elemen #scene (bukan seluruh jendela),
    // karena header & footer ikut memakai ruang vertikal halaman.
    const { width, height } = getViewportSize();
    state.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    state.renderer = new THREE.WebGLRenderer({
        antialias: state.performanceProfile.antialias,
        powerPreference: state.performanceProfile.tier === 'low' ? 'low-power' : 'high-performance',
        stencil: false
    });
    state.renderer.setPixelRatio(getPixelRatioLimit());
    state.renderer.setSize(width, height);
    state.renderer.shadowMap.enabled = true;
    // Catatan: antialias renderer dibiarkan true karena render langsung
    // (post-processing nonaktif) membutuhkannya; jalur composer memakai
    // render target MSAA sendiri sehingga MSAA ganda hanya terjadi
    // sesaat — biaya GPU-nya kecil dibanding manfaat edge yang mulus.
    document.getElementById('scene').appendChild(state.renderer.domElement);

    // Model awal mengikuti preset tersimpan (bila ada), agar pilihan
    // model terakhir pengguna tetap tampil setelah halaman dimuat ulang.
    state.params = getDefaultParams();
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) Object.assign(state.params, JSON.parse(saved));
    } catch (err) { /* preset rusak: pakai default */ }
    state.character = createCharacter(state.params.model || 'Blocky');
    state.character.userData._freshModel = true;
    state.scene.add(state.character);

    // Posisi kamera awal dihitung dari aspek layar agar karakter
    // terisi proporsional di semua device (lihat frameCamera).
    frameCamera(true);

    // Tambahkan pencahayaan
    // r155+: intensitas lampu memakai satuan fisik secara default
    // (useLegacyLights=false), jadi nilai dinaikkan agar setara r128.
    state.ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
    state.scene.add(state.ambientLight);

    state.directionalLight = new THREE.DirectionalLight(0xffffff, 1.6);
    state.directionalLight.position.set(1, 1, 1);
    state.directionalLight.castShadow = true;
    state.directionalLight.shadow.mapSize.set(
        state.performanceProfile.shadowMapSize,
        state.performanceProfile.shadowMapSize
    );
    state.scene.add(state.directionalLight);

    // Tambahkan plane untuk bayangan
    const planeGeometry = new THREE.PlaneGeometry(10, 10);
    const planeMaterial = new THREE.MeshStandardMaterial({ color: 0xcccccc });
    planeMaterial.envMapIntensity = 0.35;
    const plane = new THREE.Mesh(planeGeometry, planeMaterial);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -1.25;
    plane.receiveShadow = true;
    state.scene.add(plane);
    state.groundPlane = plane;

    // Grid & sumbu ala Blender (toggle lewat panel editor / tombol Grid).
    // Grid menggantikan lantai polos saat aktif.
    state.gridHelper = new THREE.GridHelper(10, 20, 0x888888, 0x444444);
    state.gridHelper.position.y = -1.24;
    state.gridHelper.visible = false;
    state.scene.add(state.gridHelper);
    state.axesHelper = new THREE.AxesHelper(3);
    state.axesHelper.position.y = -1.24;
    state.axesHelper.visible = false;
    state.scene.add(state.axesHelper);

    // Set background color
    state.scene.background = new THREE.Color(0x000000);

    // OrbitControls untuk interaksi drag/zoom kamera
    state.controls = new OrbitControls(state.camera, state.renderer.domElement);
    state.controls.enableDamping = true;
    state.controls.dampingFactor = 0.25;
    state.controls.minDistance = 1.2;
    state.controls.maxDistance = 12;
    // Target di tengah karakter (karakter membentang y ≈ -1.2 .. +1.15)
    state.controls.target.set(0, 0, 0);

    // Jeda render otomatis saat tab/aplikasi tidak terlihat (hemat baterai)
    document.addEventListener('visibilitychange', () => {
        if (state.renderer) {
            state.renderer.setAnimationLoop(document.hidden ? null : animate);
        }
    });

    setupGUI();
    setupEditor();
    setupPostProcessing();
    // Terapkan seluruh params default ke scene (material, shadow, lighting,
    // environment, post-processing) agar kondisi awal sesuai panel GUI —
    // sebelumnya slider GUI tampil default tapi scene memakai nilai lain.
    applyPreset();
    // Pulihkan autosave setelah seluruh editor dan scene siap.
    // Import dinamis menjaga urutan inisialisasi modul tetap sederhana.
    import('./project.js').then(({ startProjectAutosave }) => startProjectAutosave());
    updateGUIPosition();
    // setAnimationLoop: loop render yang direkomendasikan Three.js
    // (sinkron dengan XR & lebih efisien daripada requestAnimationFrame)
    state.renderer.setAnimationLoop(animate);
}

let previousFrameTime = null;

export function animate(time) {
    const now = (typeof time === 'number') ? time : performance.now();
    const delta = previousFrameTime === null ? 0 : Math.min((now - previousFrameTime) / 1000, 0.1);
    previousFrameTime = now;
    const { character, controls, renderer, scene, camera, params } = state;
    // Guard params juga: destructure params.idleAnimation pada params null
    // akan crash di tiap frame (mis. bila init gagal di tengah jalan).
    if (!character || !renderer || !params) return;

    // Perbarui OrbitControls (diperlukan agar damping aktif)
    if (controls) {
        controls.update();
    }

    // Transform grup karakter hanya dikendalikan params bila gizmo tidak
    // sedang menempel padanya — saat gizmo aktif, pengguna yang mengontrol
    // (mis. memutar karakter), dan params disinkronkan dari gizmo.
    const gizmoOnCharacter = state.transformControls &&
        state.transformControls.object === character;
    if (!gizmoOnCharacter) {
        // Animasi idle (napas): offset aditif dari params,
        // sehingga slider Position Y / Scale Y tetap berfungsi normal.
        if (params.idleAnimation) {
            const t = performance.now() * 0.001 * params.idleSpeed;
            const breath = Math.sin(t * 2) * params.idleAmplitude;
            character.position.y = params.positionY + breath;
            character.scale.y = params.scaleY * (1 + breath * 0.3);
        } else {
            character.position.y = params.positionY;
            character.scale.y = params.scaleY;
        }

        if (params.autoRotate) {
            // Kecepatan dalam radian/detik; hasil konsisten pada FPS berbeda.
            character.rotation.y += params.autoRotateSpeed * 0.6 * delta;
        }
    }

    // Penanda seleksi mengikuti objek terpilih (termasuk saat dianimasikan)
    if (state.selectionHelper && state.selectionHelper.visible && state.selected) {
        state.selectionHelper.update();
    }

    if (params.postProcessing && state.composer) {
        state.composer.render();
    } else {
        renderer.render(scene, camera);
    }
}

export function onWindowResize() {
    if (!state.camera || !state.renderer) return;

    const { width, height } = getViewportSize();
    state.camera.aspect = width / height;
    state.camera.updateProjectionMatrix();
    // PixelRatio bisa berubah saat pindah monitor / zoom browser
    state.renderer.setPixelRatio(getPixelRatioLimit());
    state.renderer.setSize(width, height);
    if (state.composer) {
        // EffectComposer punya pixelRatio sendiri; tanpa ini output
        // post-processing menjadi blur setelah resize pertama.
        state.composer.setPixelRatio(state.renderer.getPixelRatio());
        state.composer.setSize(width, height);
    }

    // Perbarui ukuran dan posisi GUI.
    // Posisi kamera tidak direset di sini (OrbitControls yang mengelolanya)
    // — kecuali bila jarak kamera kini di luar rentang framing yang masuk
    // akal untuk aspek baru (mis. karakter jadi tidak terlihat setelah
    // rotasi layar), maka jarak disesuaikan tanpa mengubah arah pandang.
    frameCamera(false);
    updateGUIPosition();
}

// Batas pixelRatio adaptif per device: layar kecil/HP dibatasi lebih rendah
// agar post-processing tidak membebani GPU, desktop tetap tajam.
function getPixelRatioLimit() {
    const dpr = window.devicePixelRatio || 1;
    const cap = state.performanceProfile ? state.performanceProfile.pixelRatioCap : 1.5;
    return Math.min(dpr, cap);
}

// Hitung jarak kamera agar karakter (tinggi total ≈ 2.3 unit) terisi
// proporsional di layar portrait maupun landscape. Di layar portrait
// jarak diperbesar mengikuti FOV horizontal yang sempit; di landscape
// jarak dikecilkan agar karakter tidak terlalu kecil.
function frameCamera(initial) {
    if (!state.camera) return;
    const { width, height } = getViewportSize();
    if (!width || !height) return;
    const aspect = width / height;
    const vFov = THREE.MathUtils.degToRad(state.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    // Tinggi mengikuti model: Blocky ≈2.3, LUMI ≈2.55 unit
    const targetHeight = (state.character && state.character.userData.baseHeight) || 2.3;
    const margin = 1.35;
    const distV = targetHeight / (2 * Math.tan(vFov / 2));
    const distH = targetHeight / (2 * Math.tan(hFov / 2));
    const ideal = Math.max(distV, distH) * margin;

    if (initial) {
        state.camera.position.set(0, 0, ideal);
        return;
    }
    // Saat resize: hanya sesuaikan bila jarak kamera saat ini jauh dari
    // ideal (mis. setelah rotasi), agar zoom manual pengguna tidak dilawan.
    const current = state.camera.position.length();
    if (current < ideal * 0.45 || current > ideal * 2.2) {
        const dir = state.camera.position.clone().normalize();
        state.camera.position.copy(dir.multiplyScalar(ideal));
    }
}

// Ukuran area tampil scene (#scene). Fallback ke ukuran jendela bila
// container belum ter-layout (mis. resize sebelum tombol "Mulai" diklik).
function getViewportSize() {
    const container = document.getElementById('scene');
    const width = (container && container.clientWidth) || window.innerWidth;
    const height = (container && container.clientHeight) || window.innerHeight;
    return { width, height };
}
