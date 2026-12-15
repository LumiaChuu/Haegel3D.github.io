# Haegel3D — catatan proyek

- Stack: situs statis di `docs/` (Three.js r160 + lil-gui via importmap CDN, tanpa build step). Serve dengan `python3 -m http.server 8000 --directory docs`.
- Scene di-init HANYA setelah tombol "Mulai Berkreasi" diklik (container `display:none` sebelumnya) — mengukur container tersembunyi menghasilkan canvas 0×0. Ukuran canvas mengikuti elemen `#scene`, bukan `window.innerWidth/innerHeight`.
- `THREE.NeutralToneMapping` tidak ada di three r160 (baru r162+) — opsi tone mapping dibuat kondisional; nilai tak dikenal di `applyPostProcessing` jatuh ke ACES.
- `onWindowResize` tidak boleh me-reset posisi kamera (OrbitControls yang mengelolanya).
- Sinkronisasi GUI memakai `gui.controllersRecursive()` (lil-gui 0.19.2), bukan iterasi manual `folders`.
