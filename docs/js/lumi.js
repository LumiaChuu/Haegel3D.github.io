// Model contoh "LUMI" — dibangun ulang dari character sheet (CH.01):
// rambut pink twin-tail + klip bintang hitam, seragam sailor putih dengan
// pita pink & permata cyan, rok plisket pink, sarung tangan fishnet.
// Modul ini mandiri (hanya THREE) agar tidak ada siklus impor dengan
// character.js; character.js yang mengimpor & memasangnya.

import * as THREE from 'three';

const PALETTE = {
    skin: '#ffd9c2',
    tights: '#fff1e6',
    hair: '#ff9fc6',
    hairDark: '#f278a8',
    white: '#ffffff',
    skirt: '#ff7fb0',
    skirtDark: '#ef5f97',
    bow: '#ff7fb0',
    black: '#23232b',
    fishnet: '#3c3c46',
    gem: '#35d3e6',
    gemEmissive: '#0e7f92',
    iris: '#f5a623',
    pupil: '#2b1a08',
    mouth: '#b03a5b',
    blush: '#ff9db4',
    brow: '#7a4a3a'
};

function mat(color, opts = {}) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness: opts.roughness !== undefined ? opts.roughness : 0.55,
        metalness: opts.metalness !== undefined ? opts.metalness : 0.05,
        transparent: !!opts.transparent,
        opacity: opts.opacity !== undefined ? opts.opacity : 1,
        emissive: opts.emissive || 0x000000,
        emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 1,
        flatShading: !!opts.flatShading,
        side: opts.side || THREE.FrontSide
    });
}

// Pembuat mesh ringkas. Flag userData:
// - noTint: tidak ikut berubah oleh kontrol warna bagian tubuh
// - noTexture: tidak ikut diberi tekstur prosedural
// - noShadow: tidak cast/receive bayangan (detail wajah kecil)
function M(geometry, material, name, opts = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name || '';
    if (opts.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
    if (opts.rot) mesh.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    if (opts.scale) mesh.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    mesh.castShadow = !opts.noShadow;
    mesh.receiveShadow = !opts.noShadow;
    if (opts.noTint) mesh.userData.noTint = true;
    if (opts.noTexture) mesh.userData.noTexture = true;
    if (opts.noShadow) mesh.userData.noShadow = true;
    return mesh;
}

// Segmen anggota tubuh antara dua titik (silinder + orientasi otomatis)
function limb(a, b, r1, r2, material, name, opts = {}) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const mesh = M(new THREE.CylinderGeometry(r2, r1, len, 14), material, name, opts);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
}

// Tabung melengkung (rambut twin-tail, ahoge)
function tube(points, radius, material, name, opts = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    return M(new THREE.TubeGeometry(curve, 24, radius, 10, false), material, name, opts);
}

// Bintang 5-sisi diekstrusi (klip rambut hitam). Titik shape disimpan di
// geometry.userData agar bisa dibangun ulang oleh sistem undo/redo.
function starGeometry(outerR, innerR, depth) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1
    });
    geo.translate(0, 0, -depth / 2);
    geo.userData.shapePoints = shape.getPoints(4).map((p) => ({ x: p.x, y: p.y }));
    return geo;
}

// Permata cyan (liontin choker & tengah pita)
function gemMesh(size, name) {
    const material = mat(PALETTE.gem, {
        roughness: 0.25, metalness: 0.1, flatShading: true,
        emissive: PALETTE.gemEmissive, emissiveIntensity: 0.55
    });
    return M(new THREE.OctahedronGeometry(size), material, name, {
        scale: [0.8, 1.25, 0.45], noTint: true, noTexture: true
    });
}

// Pita (bow) pink dengan permata di tengah — seperti di sheet
function makeBow(scale = 1) {
    const group = new THREE.Group();
    group.name = 'Pita';
    const pink = mat(PALETTE.bow, { roughness: 0.5 });
    const pinkDark = mat(PALETTE.skirtDark, { roughness: 0.5 });
    [-1, 1].forEach((side) => {
        const loop = M(new THREE.ConeGeometry(0.105, 0.21, 4), pink, 'Pita Loop', {
            pos: [side * 0.115, 0.01, 0], rot: [0, Math.PI / 4, side * -Math.PI / 2],
            scale: [1, 1, 0.38], noTint: true
        });
        group.add(loop);
        const tail = M(new THREE.BoxGeometry(0.075, 0.17, 0.02), pinkDark, 'Pita Ekor', {
            pos: [side * 0.075, -0.135, -0.012], rot: [0, 0, side * 0.38], noTint: true
        });
        group.add(tail);
    });
    const knot = M(new THREE.SphereGeometry(0.052, 16, 12), pinkDark, 'Pita Tengah', {
        scale: [1, 0.82, 0.62], noTint: true
    });
    group.add(knot);
    const gem = gemMesh(0.045, 'Permata Pita');
    gem.position.set(0, 0, 0.045);
    group.add(gem);
    group.scale.setScalar(scale);
    return group;
}

// ------------------------------------------------------------------ badan

function makeSkirt() {
    const group = new THREE.Group();
    group.name = 'Rok Plisket';
    const pink = mat(PALETTE.skirt, { roughness: 0.6 });
    const pinkDark = mat(PALETTE.skirtDark, { roughness: 0.6 });

    // Kerucut rok utama (terbuka di bawah)
    const cone = M(
        new THREE.CylinderGeometry(0.315, 0.52, 0.46, 36, 1, true),
        mat(PALETTE.skirt, { roughness: 0.6, side: THREE.DoubleSide }),
        'Rok',
        { pos: [0, -0.06, 0], noTint: true }
    );
    group.add(cone);

    // Ban pinggang
    group.add(M(new THREE.CylinderGeometry(0.325, 0.335, 0.09, 36), pinkDark, 'Ban Pinggang', {
        pos: [0, 0.185, 0], noTint: true
    }));

    // Plisket: panel tipis miring mengelilingi rok
    for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const pleat = M(new THREE.BoxGeometry(0.085, 0.44, 0.012), i % 2 ? pink : pinkDark, 'Plisket', {
            noTint: true
        });
        const rMid = 0.435;
        pleat.position.set(Math.cos(a) * rMid, -0.06, Math.sin(a) * rMid);
        pleat.rotation.y = -a + Math.PI / 2;
        pleat.rotateX(0.42);
        group.add(pleat);
    }
    return group;
}

function makeTorso() {
    const group = new THREE.Group();
    group.name = 'Torso';
    const white = mat(PALETTE.white, { roughness: 0.55 });
    const pink = mat(PALETTE.bow, { roughness: 0.5 });
    const black = mat(PALETTE.black, { roughness: 0.45 });

    // Torso utama (silinder meruncing, sedikit pipih di sumbu Z)
    const torso = M(new THREE.CylinderGeometry(0.28, 0.34, 0.58, 32), white, 'Seragam', {
        pos: [0, 0.36, 0], scale: [1, 1, 0.82], noTint: true
    });
    group.add(torso);

    // Kerah sailor: kotak pipih di punggung + panel depan berbentuk V
    const collarBack = M(new THREE.BoxGeometry(0.56, 0.30, 0.045), white, 'Kerah Belakang', {
        pos: [0, 0.60, -0.225], rot: [0.16, 0, 0], noTint: true
    });
    group.add(collarBack);
    const collarStripe = M(new THREE.BoxGeometry(0.50, 0.035, 0.012), pink, 'Garis Kerah', {
        pos: [0, 0.52, -0.255], rot: [0.16, 0, 0], noTint: true, noShadow: true
    });
    group.add(collarStripe);
    [-1, 1].forEach((side) => {
        const flap = M(new THREE.BoxGeometry(0.20, 0.34, 0.04), white, 'Kerah Depan', {
            pos: [side * 0.165, 0.54, 0.19], rot: [0.10, side * -0.30, side * 0.42], noTint: true
        });
        group.add(flap);
        const stripe = M(new THREE.BoxGeometry(0.20, 0.032, 0.012), pink, 'Garis Kerah Depan', {
            pos: [side * 0.175, 0.49, 0.205], rot: [0.10, side * -0.30, side * 0.42], noTint: true, noShadow: true
        });
        group.add(stripe);
    });

    // Choker hitam + liontin permata cyan (duduk di leher, di bawah dagu)
    const choker = M(new THREE.TorusGeometry(0.115, 0.026, 10, 28), black, 'Choker', {
        pos: [0, 0.66, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.85], noTint: true
    });
    group.add(choker);
    const pendant = gemMesh(0.055, 'Liontin Permata');
    pendant.position.set(0, 0.575, 0.245);
    pendant.rotation.x = 0.25;
    group.add(pendant);

    // Pita dada pink
    const bow = makeBow(1.15);
    bow.position.set(0, 0.46, 0.26);
    bow.rotation.x = 0.12;
    group.add(bow);

    // Garis pink di ujung lengan pendek (menempel di grup lengan)
    return group;
}

// ------------------------------------------------------------------ kepala

function makeEye(side) {
    const group = new THREE.Group();
    group.name = side < 0 ? 'Mata Kiri' : 'Mata Kanan';
    const x = side * 0.115;
    const white = mat('#ffffff', { roughness: 0.3, noTintOpt: true });
    const iris = mat(PALETTE.iris, {
        roughness: 0.35, emissive: PALETTE.iris, emissiveIntensity: 0.25
    });
    const pupil = mat(PALETTE.pupil, { roughness: 0.4 });
    const sparkle = mat('#ffffff', { roughness: 0.2, emissive: '#ffffff', emissiveIntensity: 0.9 });

    const base = M(new THREE.SphereGeometry(0.058, 20, 16), white, 'Bola Mata', {
        pos: [x, 0.02, 0.225], scale: [0.82, 1.18, 0.45], noTint: true, noTexture: true, noShadow: true
    });
    group.add(base);
    const irisMesh = M(new THREE.SphereGeometry(0.042, 20, 16), iris, 'Iris Emas', {
        pos: [x, 0.015, 0.252], scale: [0.85, 1.15, 0.4], noTint: true, noTexture: true, noShadow: true
    });
    group.add(irisMesh);
    const pupilMesh = M(new THREE.SphereGeometry(0.020, 16, 12), pupil, 'Pupil', {
        pos: [x, 0.015, 0.268], scale: [0.8, 1.2, 0.4], noTint: true, noTexture: true, noShadow: true
    });
    group.add(pupilMesh);
    const glint = M(new THREE.SphereGeometry(0.011, 10, 8), sparkle, 'Kilau Mata', {
        pos: [x - side * 0.012, 0.045, 0.276], noTint: true, noTexture: true, noShadow: true
    });
    group.add(glint);

    // Bulu mata atas: busur torus tipis hitam
    const lash = M(new THREE.TorusGeometry(0.052, 0.009, 8, 20, Math.PI * 0.95), mat(PALETTE.pupil), 'Bulu Mata', {
        pos: [x, 0.032, 0.258], rot: [0, 0, Math.PI * 0.03], scale: [0.9, 1.1, 1],
        noTint: true, noTexture: true, noShadow: true
    });
    group.add(lash);

    // Alis
    const brow = M(new THREE.BoxGeometry(0.085, 0.014, 0.01), mat(PALETTE.brow), 'Alis', {
        pos: [x, 0.115, 0.252], rot: [0, side * -0.15, side * -0.10], noTint: true, noTexture: true, noShadow: true
    });
    group.add(brow);
    return group;
}

function makeHead() {
    const group = new THREE.Group();
    group.name = 'Kepala';
    const skin = mat(PALETTE.skin, { roughness: 0.5 });
    const hair = mat(PALETTE.hair, { roughness: 0.55 });
    const hairDark = mat(PALETTE.hairDark, { roughness: 0.6 });

    // Wajah & kulit leher
    const face = M(new THREE.SphereGeometry(0.30, 36, 28), skin, 'Wajah', {
        pos: [0, 0, 0], scale: [0.92, 1.05, 0.88]
    });
    group.add(face);
    const neck = M(new THREE.CylinderGeometry(0.085, 0.10, 0.16, 18), skin, 'Leher', {
        pos: [0, -0.30, 0.01]
    });
    group.add(neck);
    // Telinga
    [-1, 1].forEach((side) => {
        group.add(M(new THREE.SphereGeometry(0.055, 14, 12), skin, 'Telinga', {
            pos: [side * 0.275, -0.01, 0], scale: [0.55, 1, 0.8]
        }));
    });

    // Mata, mulut, blush, hidung
    group.add(makeEye(-1));
    group.add(makeEye(1));
    const mouth = M(new THREE.SphereGeometry(0.032, 16, 12), mat(PALETTE.mouth, { roughness: 0.45 }), 'Mulut', {
        pos: [0, -0.135, 0.245], scale: [1.25, 0.85, 0.4], noTint: true, noTexture: true, noShadow: true
    });
    group.add(mouth);
    [-1, 1].forEach((side) => {
        const blush = M(new THREE.SphereGeometry(0.045, 14, 10),
            mat(PALETTE.blush, { roughness: 0.7, transparent: true, opacity: 0.75 }), 'Blush', {
                pos: [side * 0.165, -0.075, 0.215], scale: [1.1, 0.62, 0.3],
                noTint: true, noTexture: true, noShadow: true
            });
        group.add(blush);
    });
    const nose = M(new THREE.SphereGeometry(0.014, 10, 8), mat('#e8a583'), 'Hidung', {
        pos: [0, -0.055, 0.272], noTint: true, noTexture: true, noShadow: true
    });
    group.add(nose);

    // Rambut utama: bola rambut digeser ke belakang-atas agar wajah
    // (mata/mulut) tetap terlihat, hanya dahi & sisi kepala yang tertutup.
    const hairMain = M(new THREE.SphereGeometry(0.325, 36, 28), hair, 'Rambut', {
        pos: [0, 0.09, -0.06], scale: [1.0, 1.02, 0.92], noTint: true
    });
    group.add(hairMain);
    // Poni: bola rambut depan-atas; tepi bawahnya berhenti di atas mata
    const fringe = M(new THREE.SphereGeometry(0.315, 32, 24), hairDark, 'Poni', {
        pos: [0, 0.18, 0.02], scale: [0.97, 0.85, 0.92], noTint: true
    });
    group.add(fringe);
    // Kuncir samping (helai di depan telinga)
    [-1, 1].forEach((side) => {
        const lock = tube([
            [side * 0.27, 0.16, 0.10],
            [side * 0.315, -0.06, 0.13],
            [side * 0.30, -0.30, 0.10],
            [side * 0.27, -0.44, 0.06]
        ], 0.052, hair, 'Helai Samping', { noTint: true });
        group.add(lock);
    });

    // Twin-tail: ikatan + tabung rambut bergelombang ke bawah
    [-1, 1].forEach((side) => {
        const tie = M(new THREE.TorusGeometry(0.055, 0.022, 10, 20), mat(PALETTE.black), 'Ikatan Rambut', {
            pos: [side * 0.30, 0.24, -0.02], rot: [0.4, 0, side * 0.5], noTint: true
        });
        group.add(tie);
        const tail = tube([
            [side * 0.30, 0.26, -0.02],
            [side * 0.40, 0.10, -0.06],
            [side * 0.38, -0.16, -0.03],
            [side * 0.44, -0.38, -0.07],
            [side * 0.40, -0.58, -0.03]
        ], 0.095, hair, side < 0 ? 'Twin-Tail Kiri' : 'Twin-Tail Kanan', { noTint: true });
        group.add(tail);
        const tailTip = M(new THREE.ConeGeometry(0.085, 0.20, 14), hairDark, 'Ujung Twin-Tail', {
            pos: [side * 0.40, -0.66, -0.03], rot: [Math.PI, 0, side * 0.08], noTint: true
        });
        group.add(tailTip);

        // Klip bintang hitam di pangkal twin-tail (ciri khas LUMI)
        const star = M(starGeometry(0.105, 0.048, 0.035), mat(PALETTE.black, { roughness: 0.4, metalness: 0.15 }), 'Klip Bintang', {
            pos: [side * 0.285, 0.315, 0.10], rot: [-0.25, side * 0.45, side * 0.2], noTint: true, noTexture: true
        });
        group.add(star);
    });

    // Ahoge (helai rambut melengkung di atas kepala)
    group.add(tube([
        [0, 0.34, 0.02], [0.03, 0.46, 0.04], [0.10, 0.50, 0.02], [0.15, 0.44, -0.02]
    ], 0.016, hairDark, 'Ahoge', { noTint: true }));

    return group;
}

// ------------------------------------------------------------------ anggota

function makeArm(side, pose) {
    // Grup ber-origin di bahu agar bisa diputar dari panel transform
    const group = new THREE.Group();
    group.name = side < 0 ? 'Lengan Kiri' : 'Lengan Kanan';
    const skin = mat(PALETTE.skin, { roughness: 0.5 });
    const white = mat(PALETTE.white, { roughness: 0.55 });
    const pink = mat(PALETTE.bow, { roughness: 0.5 });
    const net = mat(PALETTE.fishnet, { roughness: 0.65 });

    // Lengan pendek seragam (silinder miring dari bahu)
    const sleeve = limb([0, 0, 0], [side * 0.10, -0.20, 0.01], 0.105, 0.095, white, 'Lengan Seragam', { noTint: true });
    group.add(sleeve);
    const sleeveBand = M(new THREE.TorusGeometry(0.098, 0.016, 8, 20), pink, 'Garis Lengan', {
        pos: [side * 0.095, -0.185, 0.01], rot: [0, 0, side * 0.45], noTint: true, noShadow: true
    });
    group.add(sleeveBand);

    // Lengan bawah kulit (pose berbeda per sisi)
    const elbow = [side * 0.10, -0.20, 0.01];
    const wrist = pose === 'peace' ? [side * 0.13, -0.42, 0.10] : [side * 0.15, -0.44, 0.02];
    group.add(limb(elbow, wrist, 0.062, 0.052, skin, 'Lengan Bawah'));

    // Sarung tangan fishnet (manset + telapak)
    const cuff = M(new THREE.CylinderGeometry(0.062, 0.068, 0.07, 16), net, 'Manset Fishnet', {
        pos: [wrist[0], wrist[1] + 0.015, wrist[2]], rot: [pose === 'peace' ? 0.35 : 0.08, 0, side * -0.12],
        noTint: true
    });
    group.add(cuff);
    const hand = M(new THREE.SphereGeometry(0.062, 16, 12), net, 'Tangan Fishnet', {
        pos: [wrist[0] + side * 0.012, wrist[1] - 0.075, wrist[2] + (pose === 'peace' ? 0.015 : 0)],
        scale: [0.85, 1.25, 0.55], rot: [pose === 'peace' ? 0.3 : 0.05, 0, side * -0.10], noTint: true
    });
    group.add(hand);
    // Jari peace sign hanya di tangan kanan (pose FRONT di sheet)
    if (pose === 'peace') {
        [-0.022, 0.022].forEach((dx, i) => {
            const finger = M(new THREE.CylinderGeometry(0.011, 0.013, 0.11, 8), net, 'Jari Peace', {
                pos: [wrist[0] + dx, wrist[1] - 0.185, wrist[2] + 0.02], rot: [0.15, 0, dx > 0 ? -0.18 : 0.18],
                noTint: true
            });
            group.add(finger);
        });
    }
    return group;
}

function makeLeg(side) {
    const group = new THREE.Group();
    group.name = side < 0 ? 'Kaki Kiri' : 'Kaki Kanan';
    const tights = mat(PALETTE.tights, { roughness: 0.6 });
    const shoeMat = mat(PALETTE.white, { roughness: 0.4 });

    // Paha & betis (stoking putih)
    group.add(limb([0, 0, 0], [side * 0.01, -0.34, 0.01], 0.088, 0.068, tights, 'Paha'));
    group.add(limb([side * 0.01, -0.34, 0.01], [side * 0.015, -0.66, 0.015], 0.064, 0.052, tights, 'Betis'));

    // Sepatu Mary Jane putih + tali
    const shoe = M(new THREE.SphereGeometry(0.085, 18, 14), shoeMat, 'Sepatu', {
        pos: [side * 0.015, -0.715, 0.045], scale: [0.85, 0.55, 1.45], noTint: true
    });
    group.add(shoe);
    const strap = M(new THREE.BoxGeometry(0.115, 0.022, 0.045), mat(PALETTE.black), 'Tali Sepatu', {
        pos: [side * 0.015, -0.685, 0.03], noTint: true, noShadow: true
    });
    group.add(strap);
    return group;
}

// ------------------------------------------------------------------ rakitan

export const LUMI_PALETTE = {
    color: '#ffffff',
    headColor: '#ffd9c2',
    armsColor: '#ffd9c2',
    legsColor: '#fff1e6'
};

export function createLumiCharacter() {
    const root = new THREE.Group();
    root.name = 'LUMI';

    // Grup dalam digeser turun agar telapak kaki LUMI menyentuh lantai
    // (y ≈ -1.2, sama seperti model Blocky) di atas plane y = -1.25.
    const inner = new THREE.Group();
    inner.name = 'LUMI Badan';
    inner.position.y = -0.42;
    root.add(inner);

    // Torso (origin di tengah badan agar transform GUI tetap masuk akal)
    const torso = makeTorso();
    torso.position.set(0, 0.02, 0);
    inner.add(torso);

    // Kepala (origin di leher)
    const head = makeHead();
    head.position.set(0, 0.98, 0.01);
    inner.add(head);

    // Lengan (origin di bahu)
    const armLeft = makeArm(-1, 'rest');
    armLeft.position.set(-0.30, 0.66, 0);
    armLeft.rotation.z = 0.10;
    inner.add(armLeft);
    const armRight = makeArm(1, 'peace');
    armRight.position.set(0.30, 0.66, 0);
    armRight.rotation.z = -0.22;
    armRight.rotation.x = -0.18;
    inner.add(armRight);

    // Rok plisket (origin di pinggang)
    const skirt = makeSkirt();
    skirt.position.set(0, 0.22, 0);
    inner.add(skirt);

    // Kaki (origin di pinggul)
    const legLeft = makeLeg(-1);
    legLeft.position.set(-0.14, -0.02, 0);
    legLeft.rotation.z = 0.045;
    inner.add(legLeft);
    const legRight = makeLeg(1);
    legRight.position.set(0.14, -0.02, 0);
    legRight.rotation.z = -0.045;
    inner.add(legRight);

    root.userData.parts = { body: torso, head, armLeft, armRight, legLeft, legRight, skirt };
    root.userData.modelType = 'LUMI';
    root.userData.baseHeight = 2.3;
    root.userData.initialTransforms = new Map();
    root.traverse((obj) => {
        obj.userData.initialPosition = obj.position.clone();
        obj.userData.initialRotation = obj.rotation.clone();
        obj.userData.initialScale = obj.scale.clone();
    });
    return root;
}

