// =============================================
//  BACKUP AUTOMÁTICO NA NUVEM
//  Guarda o backup em um gist secreto na conta do GitHub do usuário.
//  A chave de acesso fica só neste aparelho e nunca entra no backup.
//  localStorage key: marceloNuvem
//    { token, gistId, versao, enviado (resumo do conteúdo), em (ISO), estado }
//    estado: 'ok' | 'erro' | 'chave' (recusada) | 'conflito' (nuvem mudou fora daqui)
//  Dependências: utils.js, backup.js
// =============================================

var NUVEM_KEY     = 'marceloNuvem';
var NUVEM_ARQUIVO = 'treinoflow-backup.json';
var NUVEM_API     = 'https://api.github.com';
var NUVEM_LINK    = 'https://github.com/settings/tokens/new?scopes=gist&description=TreinoFlow';

var _nuvemTimer    = null;
var _nuvemEnviando = false;

function _nuvemLer() {
    try { return JSON.parse(localStorage.getItem(NUVEM_KEY)) || {}; } catch(e) { return {}; }
}

function _nuvemGravar(mudancas) {
    localStorage.setItem(NUVEM_KEY, JSON.stringify(Object.assign(_nuvemLer(), mudancas)));
}

async function _nuvemPedir(metodo, caminho, corpo, token) {
    var res = await fetch(NUVEM_API + caminho, {
        method:  metodo,
        cache:   'no-store',
        headers: { 'Authorization': 'Bearer ' + (token || _nuvemLer().token), 'Accept': 'application/vnd.github+json' },
        body:    corpo ? JSON.stringify(corpo) : undefined
    });
    if (!res.ok) {
        var erro = new Error('GitHub respondeu ' + res.status);
        erro.status = res.status;
        throw erro;
    }
    return res.json();
}

/** Conteúdo sem a data de exportação, para saber se algo mudou desde o último envio. */
function _nuvemResumo(dados) {
    var texto = JSON.stringify(dados.data), h = 5381;
    for (var i = 0; i < texto.length; i++) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0;
    return texto.length + '-' + h;
}

function _nuvemVersao(gist) {
    return gist.history && gist.history[0] ? gist.history[0].version : gist.updated_at;
}

async function _nuvemEnviar(forcar) {
    var cfg = _nuvemLer();
    if (!cfg.token || !navigator.onLine) return false;
    if (_nuvemEnviando) { nuvemAgendar(); return false; }
    if (!forcar && (cfg.estado === 'conflito' || cfg.estado === 'chave')) return false;

    var dados  = _coletarDadosApp();
    var resumo = _nuvemResumo(dados);
    if (!forcar && resumo === cfg.enviado && cfg.estado === 'ok') return true;

    _nuvemEnviando = true;
    try {
        var corpo = { description: 'Backup do TreinoFlow', files: {} };
        corpo.files[NUVEM_ARQUIVO] = { content: JSON.stringify(dados) };
        var gist = null;
        if (cfg.gistId) {
            try { gist = await _nuvemPedir('GET', '/gists/' + cfg.gistId); }
            catch (e) { if (e.status !== 404) throw e; } // apagado no GitHub: cria outro
        }
        // A versão é conferida agora, na nuvem: o estado salvo aqui pode estar velho
        if (gist && _nuvemVersao(gist) !== cfg.versao &&
            !(forcar && confirm('Há outro backup na nuvem, feito em outro aparelho.\n\nSubstituir pelos dados deste celular?'))) {
            _nuvemGravar({ estado: 'conflito' });
            if (!forcar) mostrarNotificacao('☁️ O backup da nuvem mudou em outro aparelho. Abra Backup para escolher.', 'warning');
            return false;
        }
        gist = gist
            ? await _nuvemPedir('PATCH', '/gists/' + cfg.gistId, corpo)
            : await _nuvemPedir('POST', '/gists', Object.assign({ public: false }, corpo));
        if (_nuvemLer().token !== cfg.token) return false; // desconectou durante o envio
        _nuvemGravar({ gistId: gist.id, versao: _nuvemVersao(gist), enviado: resumo, em: new Date().toISOString(), estado: 'ok' });
        return true;
    } catch (e) {
        console.warn('[nuvem]', e);
        if (_nuvemLer().token === cfg.token) _nuvemGravar({ estado: e.status === 401 ? 'chave' : 'erro' });
        return false;
    } finally {
        _nuvemEnviando = false;
    }
}

/** Chamado a cada alteração: espera um pouco e envia tudo de uma vez. */
function nuvemAgendar() {
    if (!_nuvemLer().token) return;
    clearTimeout(_nuvemTimer);
    _nuvemTimer = setTimeout(_nuvemEnviar, 3000);
}

window.addEventListener('online', nuvemAgendar);
document.addEventListener('visibilitychange', nuvemAgendar);

// ─── Conectar ────────────────────────────────────────────────────────────────

function abrirNuvem() {
    _fecharBackupModal();
    var modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modal-nuvem';
    modal.innerHTML =
        '<div class="modal-content form-compacto">' +
            '<div class="modal-header"><h2>☁️ Backup na nuvem</h2><p>Seus dados vão para a sua conta do GitHub</p></div>' +
            '<ol class="nuvem-passos">' +
                '<li><a href="' + NUVEM_LINK + '" target="_blank" rel="noopener">Abra esta página do GitHub</a> e entre na sua conta.</li>' +
                '<li>Em <strong>Expiration</strong>, escolha <strong>No expiration</strong>.</li>' +
                '<li>Não mude as permissões. No fim da página, toque em <strong>Generate token</strong>.</li>' +
                '<li>Copie o código que começa com <strong>ghp_</strong> e cole aqui.</li>' +
            '</ol>' +
            '<label>Código<input type="password" id="nuvem-token" autocomplete="off" placeholder="ghp_..."></label>' +
            '<p class="form-ajuda">O código fica só neste celular. O backup vai para um gist secreto: não aparece em buscas, mas quem tiver o link consegue abrir.</p>' +
            '<div class="form-actions">' +
                '<button class="btn-salvar" id="nuvem-btn" onclick="conectarNuvem()">Ativar</button>' +
                '<button class="btn-cancelar" onclick="_fecharNuvem()">Cancelar</button>' +
            '</div>' +
        '</div>';
    document.body.appendChild(modal);
}

function _fecharNuvem() {
    var el = document.getElementById('modal-nuvem');
    if (el) el.remove();
    abrirBackup();
}

async function conectarNuvem() {
    var token = document.getElementById('nuvem-token').value.trim();
    if (!token) return mostrarNotificacao('⚠️ Cole o código do GitHub', 'warning');
    var btn = document.getElementById('nuvem-btn');
    btn.disabled = true;
    btn.textContent = 'Conectando...';
    try {
        var gists  = await _nuvemPedir('GET', '/gists?per_page=100', null, token);
        var achado = gists.find(function(g) { return g.files && g.files[NUVEM_ARQUIVO]; });
        // Já existe backup: não sobrescreve. Quem escolhe é o usuário.
        localStorage.setItem(NUVEM_KEY, JSON.stringify(
            achado ? { token: token, gistId: achado.id, estado: 'conflito' } : { token: token }
        ));
        if (!achado && !(await _nuvemEnviar(true))) {
            localStorage.removeItem(NUVEM_KEY);
            throw new Error('envio falhou');
        }
        _fecharNuvem();
        mostrarNotificacao(achado ? '☁️ Conectado. Escolha qual backup usar.' : '☁️ Backup na nuvem ativado!');
    } catch (e) {
        console.warn('[nuvem]', e);
        btn.disabled = false;
        btn.textContent = 'Ativar';
        mostrarNotificacao(e.status === 401 ? '❌ Código recusado pelo GitHub. Confira se copiou inteiro.'
                                            : '❌ Não consegui conectar. Confira a internet e o código.', 'error');
    }
}

function desconectarNuvem() {
    if (!confirm('Desativar o backup na nuvem?\n\nO último backup continua na sua conta do GitHub.')) return;
    clearTimeout(_nuvemTimer);
    localStorage.removeItem(NUVEM_KEY);
    abrirBackup();
}

// ─── Enviar e restaurar pelo menu de backup ──────────────────────────────────

async function enviarNuvemAgora() {
    mostrarNotificacao('☁️ Enviando...');
    var ok = await _nuvemEnviar(true);
    abrirBackup();
    if (!ok && _nuvemLer().estado === 'conflito') return mostrarNotificacao('☁️ Nada foi enviado. O backup da nuvem continua como estava.');
    mostrarNotificacao(ok ? '☁️ Backup enviado!' : '❌ Não consegui enviar. Tente de novo com internet.', ok ? 'success' : 'error');
}

async function restaurarNuvem() {
    try {
        var gist    = await _nuvemPedir('GET', '/gists/' + _nuvemLer().gistId);
        var arquivo = gist.files[NUVEM_ARQUIVO];
        var texto   = arquivo.truncated ? await (await fetch(arquivo.raw_url)).text() : arquivo.content;
        var dados   = _normalizarFormatoBackup(JSON.parse(texto));
        if (!dados) throw new Error('backup inválido');
        dados._nuvemVersao = _nuvemVersao(gist);
        _fecharBackupModal();
        _mostrarPreviewImportacao(dados);
    } catch (e) {
        console.warn('[nuvem]', e);
        mostrarNotificacao('❌ Não consegui ler o backup da nuvem.', 'error');
    }
}

/** Depois de restaurar da nuvem, este aparelho volta a enviar normalmente. */
function nuvemAposImportar(dados) {
    if (dados._nuvemVersao) _nuvemGravar({ versao: dados._nuvemVersao, enviado: null, estado: 'ok' });
    nuvemAgendar();
}

function nuvemSecaoHTML() {
    var cfg = _nuvemLer();
    var titulo = '<div class="bkp-section-title">☁️ Backup na Nuvem</div>';
    if (!cfg.token) {
        return titulo + '<div class="bkp-info-card bkp-info-card--empty"><span class="bkp-info-icon">☁️</span>' +
            '<span class="bkp-info-text">Desativado. Se o celular for perdido ou os dados do Chrome forem limpos, só um arquivo exportado recupera os treinos.</span></div>' +
            '<button class="nuvem-btn nuvem-btn--ativar" onclick="abrirNuvem()">☁️ Ativar backup automático</button>';
    }
    var textos = {
        ok:       'Ativo. Último envio: ' + (cfg.em ? new Date(cfg.em).toLocaleString('pt-BR') : 'pendente'),
        erro:     'Não consegui enviar da última vez. Tento de novo sozinho quando houver internet.',
        chave:    'O GitHub recusou o código. Desative e ative de novo com um código novo.',
        conflito: 'Já existe outro backup na nuvem. Restaure o da nuvem ou envie o deste celular.'
    };
    return titulo + '<div class="bkp-info-card' + (cfg.estado === 'ok' ? '' : ' bkp-info-card--empty') + '">' +
        '<span class="bkp-info-icon">' + (cfg.estado === 'ok' ? '✅' : '⚠️') + '</span>' +
        '<span class="bkp-info-text">' + esc(textos[cfg.estado] || textos.erro) + '</span></div>' +
        '<div class="nuvem-acoes">' +
            '<button class="nuvem-btn" onclick="enviarNuvemAgora()">Enviar agora</button>' +
            (cfg.gistId ? '<button class="nuvem-btn" onclick="restaurarNuvem()">Restaurar</button>' : '') +
            '<button class="nuvem-btn" onclick="desconectarNuvem()">Desativar</button>' +
        '</div>';
}
