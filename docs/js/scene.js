// Inisialisasi scene Three.js, loop animasi, dan penanganan resize.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { state } from './state.js';
import { createCharacter } from './character.js';
import { setupGUI, updateGUIPosition } from './gui.js';
import { setupPostProcessing } from './postprocessing.js';
import { applyPreset } from './preset.js';

export function init() {
    state.scene = new THREE.Scene();

    // Ukuran canvas mengikuti elemen #scene (bukan seluruh jendela),
    // karena header & footer ikut memakai ruang vertikal halaman.
    const { width, height } = getViewportSize();
    state.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    state.renderer = new THREE.WebGLRenderer({ antialias: true });
    // Batasi pixelRatio (post-processing mahal di layar HiDPI/mobile)
    state.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    state.renderer.setSize(width, height);
    state.renderer.shadowMap.enabled = true;
    document.getElementById('scene').appendChild(state.renderer.domElement);

    state.character = createCharacter();
    state.scene.add(state.character);

    state.camera.position.z = 5;

    // Tambahkan pencahayaan
    // r155+: intensitas lampu memakai satuan fisik secara default
    // (useLegacyLights=false), jadi nilai dinaikkan agar setara r128.
    state.ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
    state.scene.add(state.ambientLight);

    state.directionalLight = new THREE.DirectionalLight(0xffffff, 1.6);
    state.directionalLight.position.set(1, 1, 1);
    state.directionalLight.castShadow = true;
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

    // Set background color
    state.scene.background = new THREE.Color(0x000000);

    // OrbitControls untuk interaksi drag/zoom kamera
    state.controls = new OrbitControls(state.camera, state.renderer.domElement);
    state.controls.enableDamping = true;
    state.controls.dampingFactor = 0.25;
    state.controls.minDistance = 2;
    state.controls.maxDistance = 15;

    setupGUI();
    setupPostProcessing();
    // Terapkan seluruh params default ke scene (material, shadow, lighting,
    // environment, post-processing) agar kondisi awal sesuai panel GUI —
    // sebelumnya slider GUI tampil default tapi scene memakai nilai lain.
    applyPreset();
    updateGUIPosition();
    animate();
}

export function animate() {
    requestAnimationFrame(animate);

    const { character, controls, renderer, scene, camera, params } = state;
    // Guard params juga: destructure params.idleAnimation pada params null
    // akan crash di tiap frame (mis. bila init gagal di tengah jalan).
    if (!character || !renderer || !params) return;

    // Perbarui OrbitControls (diperlukan agar damping aktif)
    if (controls) {
        controls.update();
    }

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
        character.rotation.y += params.autoRotateSpeed * 0.01;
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
    state.renderer.setSize(width, height);
    if (state.composer) {
        // EffectComposer punya pixelRatio sendiri; tanpa ini output
        // post-processing menjadi blur setelah resize pertama.
        state.composer.setPixelRatio(state.renderer.getPixelRatio());
        state.composer.setSize(width, height);
    }

    // Perbarui ukuran dan posisi GUI.
    // Posisi kamera sengaja tidak direset di sini: OrbitControls yang
    // mengelolanya, dan me-reset position.z tiap resize membuat kamera
    // loncat saat pengguna sedang zoom/pan.
    updateGUIPosition();
}

// Ukuran area tampil scene (#scene). Fallback ke ukuran jendela bila
// container belum ter-layout (mis. resize sebelum tombol "Mulai" diklik).
function getViewportSize() {
    const container = document.getElementById('scene');
    const width = (container && container.clientWidth) || window.innerWidth;
    const height = (container && container.clientHeight) || window.innerHeight;
    return { width, height };
}
