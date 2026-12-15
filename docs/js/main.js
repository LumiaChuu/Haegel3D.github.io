// Bootstrap: pasang event listener global & tombol "Mulai Berkreasi".
// Entry point ES module yang dimuat dari index.html.

import { init, onWindowResize } from './scene.js';

window.addEventListener('load', init);
window.addEventListener('resize', onWindowResize);
window.addEventListener('orientationchange', onWindowResize);

document.getElementById('start-creating').addEventListener('click', () => {
    document.getElementById('container').style.display = 'block';
    document.getElementById('start-creating').style.display = 'none';
});

// Sembunyikan container saat halaman dimuat
document.getElementById('container').style.display = 'none';
