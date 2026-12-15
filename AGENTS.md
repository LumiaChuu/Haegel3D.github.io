# Haegel3D — catatan proyek

- Stack: situs statis di `docs/` (Three.js r160 + lil-gui via importmap CDN, tanpa build step). Serve dengan `python3 -m http.server 8000 --directory docs`.
- Scene di-init HANYA setelah tombol "Mulai Berkreasi" diklik (container `display:none` sebelumnya) — mengukur container tersembunyi menghasilkan canvas 0×0. Ukuran canvas mengikuti elemen `#scene`, bukan `window.innerWidth/innerHeight`.
- `THREE.NeutralToneMapping` tidak ada di three r160 (baru r162+) — opsi tone mapping dibuat kondisional; nilai tak dikenal di `applyPostProcessing` jatuh ke ACES.
- `onWindowResize` tidak boleh me-reset posisi kamera (OrbitControls yang mengelolanya).
- Sinkronisasi GUI memakai `gui.controllersRecursive()` (lil-gui 0.19.2), bukan iterasi manual `folders`.
- `EffectComposer` punya pixelRatio sendiri — samakan dengan renderer di `setupPostProcessing` dan tiap `onWindowResize`, kalau tidak output blur setelah resize.
- `main.js` memasang `window.__haegel3dReady`; watchdog inline di `index.html` menampilkan pesan bila modul gagal dimuat (CDN mati) setelah 10 detik. Kegagalan `init()` (WebGL tidak tersedia) ditangkap try/catch dan tombol berubah jadi "muat ulang".
- Framing kamera adaptif di `frameCamera()` (scene.js): jarak dihitung dari FOV & aspek agar karakter (tinggi ≈2.3 unit) terisi proporsional di semua device; saat resize hanya disesuaikan bila jarak kini jauh dari ideal (rotasi layar), tidak melawan zoom manual. Loop render memakai `setAnimationLoop` + jeda saat tab hidden.
- Optimasi device: pixelRatio maks 1.5 di layar kecil (min dimension ≤480) / RAM ≤2GB, MSAA composer 2x di layar kecil, canvas environment 512×256 di layar kecil, viewport `100svh` (tidak melompat saat address bar mobile berubah) + `viewport-fit=cover` & safe-area.
- Footer HARUS di luar `#container` (di `index.html`) dan `#gui-container` memakai `z-index: 20`: `backdrop-filter` pada footer membuat stacking context yang menutupi tombol "Buka Kontrol" (panel mobile diposisikan di bawah layar, tepat di area footer). Klik setelah drag di tombol toggle diabaikan via flag `suppressClick` (stopPropagation tidak menghentikan listener lain di elemen yang sama).
