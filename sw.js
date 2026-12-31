// Aumente a versão ao publicar mudanças nos arquivos abaixo.
const CACHE_PREFIX = 'tm-';
// Ao subir esta versão, mude também o número no topo da tela (index.html, version-badge)
const CACHE_NAME   = CACHE_PREFIX + 'v11.1.0';
const TEMPO_LIMITE_REDE_MS = 3000;

// Caminhos relativos: funciona na raiz (Firebase) e em subpasta (GitHub Pages).
const ARQUIVOS = [
    './',
    'index.html',
    'manifest.json',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'Assets/logo-treinoflow.png',
    'css/style.css',
    'js/utils.js',
    'js/data.js',
    'js/storage.js',
    'js/series.js',
    'js/config-exercicio.js',
    'js/timer.js',
    'js/treinos.js',
    'js/treino-session.js',
    'js/historico-detalhado.js',
    'js/recordes.js',
    'js/historico.js',
    'js/evolucao.js',
    'js/agenda.js',
    'js/biblioteca.js',
    'js/progressao.js',
    'js/dashboard.js',
    'js/analise.js',
    'js/medidas.js',
    'js/bioimpedancia.js', // js/ocr fica de fora: só é baixado (e guardado) no primeiro exame
    'js/backup.js',
    'js/nuvem.js',
    'js/pwa.js',
    'js/app.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            // cache: 'reload' ignora o cache HTTP e baixa a versão atual
            .then((cache) => cache.addAll(ARQUIVOS.map((url) => new Request(url, { cache: 'reload' }))))
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            // Só os caches deste app: outros projetos podem dividir o mesmo domínio
            .then((nomes) => Promise.all(
                nomes.filter((n) => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME).map((n) => caches.delete(n))
            ))
            .then(() => self.clients.claim())
    );
});

// Rede primeiro; se falhar ou demorar (sinal ruim na academia), usa o cache.
async function redeComCache(event) {
    const cache = await caches.open(CACHE_NAME);
    const rede = fetch(event.request, { cache: 'no-cache' }).then((res) => {
        if (res.ok) event.waitUntil(cache.put(event.request, res.clone()));
        return res;
    });
    const doCache = async () =>
        (await cache.match(event.request, { ignoreSearch: true })) ||
        (event.request.mode === 'navigate' ? cache.match('index.html') : undefined);

    const limite = new Promise((resolve) => setTimeout(resolve, TEMPO_LIMITE_REDE_MS));
    try {
        const rapida = await Promise.race([rede, limite]);
        if (rapida) return rapida;
    } catch (e) {
        return (await doCache()) || Response.error();
    }
    return (await doCache()) || rede;
}

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    if (new URL(event.request.url).origin !== self.location.origin) return;
    event.respondWith(redeComCache(event));
});

// "Atualizar agora" no aviso de nova versão (js/pwa.js)
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
