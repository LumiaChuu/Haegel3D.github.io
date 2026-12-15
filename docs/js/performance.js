// Profil kualitas berdasarkan kemampuan perangkat, bukan ukuran layar saja.
// API deviceMemory/hardwareConcurrency tidak tersedia di semua browser;
// gunakan fallback konservatif tanpa menghalangi perangkat modern.
export function getDeviceProfile() {
    const memory = Number(navigator.deviceMemory) || 0;
    const cores = Number(navigator.hardwareConcurrency) || 0;
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const saveData = !!(connection && connection.saveData);
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const mobile = coarsePointer || Math.min(window.innerWidth, window.innerHeight) <= 600;
    const constrained = saveData || (memory > 0 && memory <= 2) || (cores > 0 && cores <= 4);
    const moderate = (memory > 0 && memory <= 4) || (cores > 0 && cores <= 6);
    const tier = constrained ? 'low' : (moderate || mobile ? 'medium' : 'high');

    return {
        tier,
        pixelRatioCap: tier === 'low' ? 1 : tier === 'medium' ? 1.5 : 2,
        antialias: tier === 'high',
        shadowMapSize: tier === 'low' ? 512 : tier === 'medium' ? 1024 : 2048,
        composerSamples: tier === 'low' ? 0 : tier === 'medium' ? 2 : 4,
        renderTargetType: tier === 'low' ? 'byte' : 'half-float'
    };
}
