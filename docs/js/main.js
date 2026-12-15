// Bootstrap: pasang event listener global & tombol "Mulai Berkreasi".
// Entry point ES module yang dimuat dari index.html.
//
// Scene Three.js baru di-init setelah tombol diklik, karena container
// disembunyikan (display: none) sebelum itu — mengukur container yang
// tersembunyi menghasilkan canvas 0x0, dan ukuran jendela penuh tidak
// sesuai area tampilnya (header/footer ikut memakai ruang).

import { init, onWindowResize } from './scene.js';

// Penanda untuk watchdog di index.html: bila modul ini gagal dimuat
// (mis. CDN tidak terjangkau), watchdog menampilkan pesan error.
window.__haegel3dReady = true;
const errorBox = document.getElementById('load-error');
if (errorBox) errorBox.style.display = 'none';

let started = false;
let failed = false;

function startCreating() {
    const button = document.getElementById('start-creating');

    // Setelah gagal di percobaan pertama, tombol berfungsi sebagai "muat ulang"
    // agar tidak ada risiko init setengah jalan yang terduplikasi.
    if (failed) {
        location.reload();
        return;
    }
    if (started) return;

    button.disabled = true;
    button.textContent = 'Memuat...';

    try {
        // Tampilkan container (display:flex dari class .visible di styles.css),
        // lalu init scene — pengukuran ukuran container kini valid.
        document.getElementById('container').classList.add('visible');
        button.style.display = 'none';

        init();
        started = true;
    } catch (err) {
        console.error('Gagal memulai aplikasi:', err);
        failed = true;

        document.getElementById('container').classList.remove('visible');
        button.style.display = '';
        button.disabled = false;
        button.textContent = 'Gagal memulai — ketuk untuk memuat ulang';

        if (errorBox) {
            errorBox.textContent = 'Terjadi kesalahan saat memulai aplikasi ' +
                '(kemungkinan WebGL tidak tersedia di browser ini): ' + err.message;
            errorBox.style.display = 'block';
        }
    }
}

document.getElementById('start-creating').addEventListener('click', startCreating);
window.addEventListener('resize', onWindowResize);
window.addEventListener('orientationchange', onWindowResize);
