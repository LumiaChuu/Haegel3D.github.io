// Bootstrap: pasang event listener global & tombol "Mulai Berkreasi".
// Entry point ES module yang dimuat dari index.html.
//
// Scene Three.js baru di-init setelah tombol diklik, karena container
// disembunyikan (display: none) sebelum itu — mengukur container yang
// tersembunyi menghasilkan canvas 0x0, dan ukuran jendela penuh tidak
// sesuai area tampilnya (header/footer ikut memakai ruang).

import { init, onWindowResize } from './scene.js';

let started = false;

function startCreating() {
    if (started) return;
    started = true;

    // Tampilkan container (display:flex dari class .visible di styles.css),
    // lalu init scene — pengukuran ukuran container kini valid.
    document.getElementById('container').classList.add('visible');
    document.getElementById('start-creating').style.display = 'none';

    init();
}

document.getElementById('start-creating').addEventListener('click', startCreating);
window.addEventListener('resize', onWindowResize);
window.addEventListener('orientationchange', onWindowResize);
