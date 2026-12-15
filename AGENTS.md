# Haegel3D — catatan proyek

- Stack: situs statis di `docs/` (Three.js r160 + lil-gui via importmap CDN, tanpa build step). Serve dengan `python3 -m http.server 8000 --directory docs`.
- Scene di-init HANYA setelah tombol "Mulai Berkreasi" diklik (container `display:none` sebelumnya) — mengukur container tersembunyi menghasilkan canvas 0×0. Ukuran canvas mengikuti elemen `#scene`, bukan `window.innerWidth/innerHeight`.
- `THREE.NeutralToneMapping` tidak ada di three r160 (baru r162+) — opsi tone mapping dibuat kondisional; nilai tak dikenal di `applyPostProcessing` jatuh ke ACES.
- `onWindowResize` tidak boleh me-reset posisi kamera (OrbitControls yang mengelolanya).
- Sinkronisasi GUI memakai `gui.controllersRecursive()` (lil-gui 0.19.2), bukan iterasi manual `folders`.
- `EffectComposer` punya pixelRatio sendiri — samakan dengan renderer di `setupPostProcessing` dan tiap `onWindowResize`, kalau tidak output blur setelah resize.
- `main.js` memasang `window.__haegel3dReady`; watchdog inline di `index.html` menampilkan pesan bila modul gagal dimuat (CDN mati) setelah 10 detik. Kegagalan `init()` (WebGL tidak tersedia) ditangkap try/catch dan tombol berubah jadi "muat ulang".
