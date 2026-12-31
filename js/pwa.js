// =============================================
//  PWA — Registro do SW, banner de atualização e status offline
//  Depende de: utils.js (mostrarNotificacao, esc)
//  Deve carregar DEPOIS de todos os módulos, ANTES de app.js
// =============================================


// ─── Registro do Service Worker ──────────────────────────────────────────────
(function initPWA() {
    if (!('serviceWorker' in navigator)) return;

    var _updatePending = false;

    navigator.serviceWorker.register('sw.js')
        .then(function(reg) {
            console.log('[PWA] SW registrado:', reg.scope);

            // SW já está esperando (atualização pendente desde antes do carregamento)
            if (reg.waiting) {
                _mostrarBannerAtualizacao(reg.waiting);
            }

            // Nova versão baixada enquanto a página está aberta
            reg.addEventListener('updatefound', function() {
                var novaSW = reg.installing;
                novaSW.addEventListener('statechange', function() {
                    if (novaSW.state === 'installed' && navigator.serviceWorker.controller) {
                        _mostrarBannerAtualizacao(novaSW);
                    }
                });
            });

            // Verificar por atualização ao ficar online
            window.addEventListener('online', function() {
                reg.update().catch(function() {});
            });
        })
        .catch(function(err) {
            console.warn('[PWA] SW não registrado:', err);
        });

    // Recarrega só quando o usuário tocou em "Atualizar agora": nunca na
    // primeira instalação nem no meio de um treino
    var _atualizando = false;
    navigator.serviceWorker.addEventListener('controllerchange', function() {
        if (!_atualizando) return;
        _atualizando = false;
        window.location.reload();
    });

    // ─── Banner "Nova versão disponível" ─────────────────────────────────────
    function _mostrarBannerAtualizacao(swEsperando) {
        if (_updatePending) return;
        _updatePending = true;

        // Remove banner anterior se existir
        var old = document.getElementById('pwa-update-banner');
        if (old) old.remove();

        var banner = document.createElement('div');
        banner.id = 'pwa-update-banner';
        banner.className = 'pwa-update-banner';
        banner.setAttribute('role', 'alert');
        banner.innerHTML =
            '<div class="pwa-update-body">' +
            '<span class="pwa-update-icon">🚀</span>' +
            '<span class="pwa-update-msg">Nova versão disponível. Deseja atualizar agora?</span>' +
            '</div>' +
            '<div class="pwa-update-actions">' +
            '<button id="pwa-btn-depois"  class="pwa-btn pwa-btn--depois">Depois</button>' +
            '<button id="pwa-btn-atualizar" class="pwa-btn pwa-btn--atualizar">Atualizar agora</button>' +
            '</div>';

        document.body.appendChild(banner);

        document.getElementById('pwa-btn-atualizar').addEventListener('click', function() {
            banner.classList.add('pwa-update-banner--saindo');
            _atualizando = true;
            swEsperando.postMessage({ type: 'SKIP_WAITING' });
        });

        document.getElementById('pwa-btn-depois').addEventListener('click', function() {
            banner.classList.add('pwa-update-banner--saindo');
            setTimeout(function() { banner.remove(); }, 350);
            _updatePending = false;
        });
    }
})();

// ─── Status offline / online ─────────────────────────────────────────────────
(function initOnlineStatus() {
    var _offlineBanner = null;
    var _hideTimer     = null;

    function _mostrarOffline() {
        if (_offlineBanner) return;
        _offlineBanner = document.createElement('div');
        _offlineBanner.id = 'pwa-offline-banner';
        _offlineBanner.className = 'pwa-offline-banner';
        _offlineBanner.setAttribute('role', 'status');
        _offlineBanner.innerHTML =
            '<span class="pwa-offline-icon">📡</span>' +
            '<span class="pwa-offline-msg">Você está offline</span>';
        document.body.appendChild(_offlineBanner);
    }

    function _mostrarOnline() {
        if (!_offlineBanner) return;
        _offlineBanner.classList.add('pwa-offline-banner--online');
        _offlineBanner.innerHTML =
            '<span class="pwa-offline-icon">✅</span>' +
            '<span class="pwa-offline-msg">Conexão restaurada</span>';
        clearTimeout(_hideTimer);
        _hideTimer = setTimeout(function() {
            if (_offlineBanner) { _offlineBanner.remove(); _offlineBanner = null; }
        }, 2500);
    }

    window.addEventListener('offline', _mostrarOffline);
    window.addEventListener('online',  _mostrarOnline);

    // Verifica estado inicial (caso abra offline)
    if (!navigator.onLine) {
        // Pequeno delay para o DOM estar pronto
        setTimeout(_mostrarOffline, 800);
    }
})();
