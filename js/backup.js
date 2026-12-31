// =============================================
//  BACKUP AVANÇADO v4.0
//  - Formato unificado: { app, version, exportedAt, data:{...} }
//  - Prévia antes de importar (data, versão, contagens)
//  - Mesclar ou substituir ao importar
//  - Backup automático de segurança antes de qualquer importação
//  - Restaurar o último backup de segurança local
//  - Validação de JSON e erros amigáveis
//  - Compatibilidade total com formatos legados (v1–v3.4)
//  Dependências: utils.js, storage.js, data.js, treinos.js
// =============================================

var BACKUP_AUTO_KEY = 'marceloAutoBackup';
var BACKUP_META_KEY = 'marceloBackupMeta';  // { lastExportAt: ISO }

// Séries, pesos e conclusões de todas as versões do app
var BACKUP_CHAVES_SETS = /^(peso_|series_|reps_|concluido_|serie_concluida_|sets_)/;

// Campo do backup → chave do localStorage (conteúdo em JSON)
var BACKUP_CAMPOS = {
    history:                'marceloHistorico',
    historyV2:              HIST_V2_KEY,
    exerciseLibrary:        'marceloBibliotecaExercicios',
    weeklySchedule:         'marceloAgendaSemanal',
    progressionSuggestions: 'marceloProgressaoSugestoes',
    progressionPrefill:     'marceloProgressaoPrefill',
    sessionSubstitutions:   SUBST_KEY,
    restSeconds:            'tempoDescanso',
    exerciseConfig:         CFG_EX_KEY,
    bodyMeasurements:       MEDIDAS_KEY
};

// ─── Coleta todos os dados do app ────────────────────────────────────────────
function _coletarDadosApp() {
    var data = { workoutTypes: JSON.parse(JSON.stringify(todosTipos)), sets: {} };
    Object.keys(BACKUP_CAMPOS).forEach(function(campo) {
        data[campo] = _safeParse(localStorage.getItem(BACKUP_CAMPOS[campo]));
    });
    data.history         = data.history         || [];
    data.historyV2       = data.historyV2       || [];
    data.exerciseLibrary = data.exerciseLibrary || [];
    Object.keys(localStorage).forEach(function(k) {
        if (BACKUP_CHAVES_SETS.test(k)) data.sets[k] = localStorage.getItem(k);
    });
    return { app: 'APP_Treinos', version: '4.0', exportedAt: new Date().toISOString(), data: data };
}

// ─── Exportar ────────────────────────────────────────────────────────────────
function exportarBackup() {
    var dados  = _coletarDadosApp();
    dados.data.originalCopy = localStorage.getItem(CHAVE_COPIA) || undefined;
    var json   = JSON.stringify(dados, null, 2);
    var blob   = new Blob([json], { type: 'application/json' });
    var url    = URL.createObjectURL(blob);
    var a      = document.createElement('a');
    var d      = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
    a.href     = url;
    a.download = 'treinos-backup-' + d + '.json';
    a.click();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000); // no Android o download começa depois
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify({ lastExportAt: dados.exportedAt }));
    mostrarNotificacao('💾 Backup exportado com sucesso!');
    _fecharBackupModal();
    setTimeout(abrirBackup, 350);
}

// ─── Backup automático de segurança (salvo no localStorage) ──────────────────
function _criarAutoBackup() {
    var dados = _coletarDadosApp();
    dados._source = 'auto-pre-import';
    try {
        localStorage.setItem(BACKUP_AUTO_KEY, JSON.stringify(dados));
        return true;
    } catch (e) { return false; } // sem espaço
}

// ─── Restaurar backup de segurança ───────────────────────────────────────────
function restaurarAutoBackup() {
    var raw = localStorage.getItem(BACKUP_AUTO_KEY);
    if (!raw) { mostrarNotificacao('⚠️ Nenhum backup de segurança disponível.', 'error'); return; }
    var dados = _safeParse(raw);
    if (!dados) { mostrarNotificacao('❌ Backup de segurança corrompido.', 'error'); return; }
    var d = dados.exportedAt ? new Date(dados.exportedAt).toLocaleString('pt-BR') : '?';
    _fecharBackupModal();
    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'bkpRestaurarOverlay';
    overlay.innerHTML =
        '<div class="modal-content" style="max-width:400px">' +
        '<div class="modal-header"><h2>🔄 Restaurar Backup de Segurança</h2>' +
        '<p>Salvo automaticamente em ' + esc(d) + '</p></div>' +
        '<p class="bkp-restore-aviso">Esta operação vai substituir todos os dados atuais pelos dados salvos automaticamente antes da última importação.</p>' +
        '<div class="bkp-preview-actions">' +
        '<button onclick="_fecharRestaurarModal()" class="bkp-preview-btn bkp-preview-btn--cancel">Cancelar</button>' +
        '<button onclick="_confirmarRestaurarAuto()" class="bkp-preview-btn bkp-preview-btn--replace">🔄 Confirmar</button>' +
        '</div></div>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', function(e) { if (e.target === overlay) _fecharRestaurarModal(); });
}

function _fecharRestaurarModal() {
    var el = document.getElementById('bkpRestaurarOverlay');
    if (el) el.remove();
    abrirBackup();
}

function _confirmarRestaurarAuto() {
    var dados = _safeParse(localStorage.getItem(BACKUP_AUTO_KEY));
    var el = document.getElementById('bkpRestaurarOverlay');
    if (el) el.remove();
    if (!dados) { mostrarNotificacao('❌ Backup de segurança inválido.', 'error'); return; }
    _aplicarImportacao(dados, 'desfazer');
}

// ─── Modal principal de backup ───────────────────────────────────────────────
function abrirBackup() {
    _fecharBackupModal();
    var meta    = _safeParse(localStorage.getItem(BACKUP_META_KEY));
    var autoBkp = _safeParse(localStorage.getItem(BACKUP_AUTO_KEY));
    var lastExport = meta && meta.lastExportAt ? new Date(meta.lastExportAt).toLocaleString('pt-BR') : null;
    var lastAuto   = autoBkp && autoBkp.exportedAt ? new Date(autoBkp.exportedAt).toLocaleString('pt-BR') : null;

    var numTipos = 0, numTrein = 0, numEx = 0;
    if (Array.isArray(todosTipos)) {
        numTipos = todosTipos.length;
        todosTipos.forEach(function(t) {
            if (t && Array.isArray(t.treinos)) {
                numTrein += t.treinos.length;
                t.treinos.forEach(function(tr) {
                    if (tr && Array.isArray(tr.exercicios)) numEx += tr.exercicios.length;
                });
            }
        });
    }
    var numHist = carregarHistoricoCompleto().length;

    var html =
        '<div class="modal-overlay" id="bkpMainOverlay">' +
        '<div class="modal-content bkp-modal">' +
        '<div class="modal-header"><h2>💾 Central de Backup</h2><p>Exporte, importe ou restaure seus dados de treino</p></div>' +

        '<div class="bkp-section-title">📊 Dados Atuais</div>' +
        '<div class="bkp-stats-grid">' +
        '<div class="bkp-stat"><span class="bkp-stat-val">' + numTipos + '</span><span class="bkp-stat-lbl">Tipos</span></div>' +
        '<div class="bkp-stat"><span class="bkp-stat-val">' + numTrein + '</span><span class="bkp-stat-lbl">Treinos</span></div>' +
        '<div class="bkp-stat"><span class="bkp-stat-val">' + numEx    + '</span><span class="bkp-stat-lbl">Exercícios</span></div>' +
        '<div class="bkp-stat"><span class="bkp-stat-val">' + numHist  + '</span><span class="bkp-stat-lbl">Históricos</span></div>' +
        '</div>' +

        nuvemSecaoHTML() +

        '<div class="bkp-section-title">🕐 Último Backup Exportado</div>' +
        '<div class="bkp-info-card' + (lastExport ? '' : ' bkp-info-card--empty') + '">' +
        '<span class="bkp-info-icon">' + (lastExport ? '📅' : '⚠️') + '</span>' +
        '<span class="bkp-info-text">' + (lastExport ? esc(lastExport) : 'Nenhum backup exportado neste dispositivo') + '</span>' +
        '</div>' +

        '<div class="bkp-section-title">🛡️ Backup de Segurança Local</div>' +
        '<div class="bkp-info-card' + (lastAuto ? '' : ' bkp-info-card--empty') + '">' +
        '<span class="bkp-info-icon">🔒</span>' +
        '<span class="bkp-info-text">' +
        (lastAuto ? esc(lastAuto) + '<small> — criado antes da última importação</small>' : 'Criado automaticamente antes de qualquer importação') +
        '</span></div>' +

        '<div class="bkp-actions">' +
        '<button class="bkp-btn bkp-btn--export" onclick="exportarBackup()">' +
        '<span class="bkp-btn-icon">💾</span>' +
        '<span class="bkp-btn-text"><strong>Exportar Backup</strong><small>Baixar arquivo JSON completo</small></span>' +
        '</button>' +
        '<button class="bkp-btn bkp-btn--import" onclick="importarBackup()">' +
        '<span class="bkp-btn-icon">📂</span>' +
        '<span class="bkp-btn-text"><strong>Importar Backup</strong><small>Selecionar arquivo .json</small></span>' +
        '</button>' +
        '<button class="bkp-btn bkp-btn--restore' + (lastAuto ? '' : ' bkp-btn--disabled') + '"' +
        (lastAuto ? ' onclick="restaurarAutoBackup()"' : ' disabled') + '>' +
        '<span class="bkp-btn-icon">🔄</span>' +
        '<span class="bkp-btn-text"><strong>Restaurar Segurança</strong><small>' +
        (lastAuto ? 'Desfazer última importação' : 'Nenhum backup disponível') + '</small></span>' +
        '</button>' +
        '</div>' +

        '<button onclick="_fecharBackupModal()" class="bkp-fechar-btn">✕ Fechar</button>' +
        '</div></div>';

    document.body.insertAdjacentHTML('beforeend', html);
    document.getElementById('bkpMainOverlay').addEventListener('click', function(e) {
        if (e.target === this) _fecharBackupModal();
    });
}

function _fecharBackupModal() {
    var el = document.getElementById('bkpMainOverlay');
    if (el) el.remove();
}

// ─── Disparar seleção de arquivo ─────────────────────────────────────────────
function importarBackup() {
    _fecharBackupModal();
    document.getElementById('inputImportacao').click();
}

// ─── Processar arquivo selecionado ───────────────────────────────────────────
function processarImportacao(event) {
    var file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    var reader = new FileReader();
    reader.onload = function(e) {
        var dados;
        try {
            dados = JSON.parse(e.target.result);
        } catch (err) {
            _mostrarErroBkp('O arquivo selecionado não é um JSON válido. Verifique se o arquivo não está corrompido.');
            return;
        }
        var normalizado = _normalizarFormatoBackup(dados);
        if (!normalizado) {
            _mostrarErroBkp('Estrutura de backup inválida ou arquivo vazio. O arquivo não contém dados de treino reconhecíveis.');
            return;
        }
        _mostrarPreviewImportacao(normalizado);
    };
    reader.readAsText(file);
}

// ─── Normaliza qualquer formato legado para v4.0 ─────────────────────────────
function _normalizarFormatoBackup(raw) {
    if (!raw || typeof raw !== 'object') return null;
    // Já é formato v4.0
    if (raw.app === 'APP_Treinos' && raw.data && Array.isArray(raw.data.workoutTypes)) {
        raw.data.workoutTypes = normalizarExercicios(raw.data.workoutTypes);
        garantirIds(raw.data.workoutTypes);
        raw.data.workoutTypes = raw.data.workoutTypes.filter(function(t) { return t && Array.isArray(t.treinos); });
        return raw.data.workoutTypes.length ? raw : null;
    }
    // Formatos legados v1–v3.4
    var lista, hist, histV2, agenda, bib, progSug, progPref, pesos;
    if (Array.isArray(raw)) {
        lista = raw;
    } else if (Array.isArray(raw.treinos)) {
        lista = raw.treinos; hist = raw.historico || null; histV2 = raw.historicoV2 || null;
        agenda = raw.agendaSemanal || null; bib = raw.bibliotecaExercicios || null;
        progSug = raw.progressaoSugestoes || null; progPref = raw.progressaoPrefill || null;
        pesos = raw.pesos || null;
        // v3.x: histórico no formato antigo, dentro do objeto localStorage
        if (!hist && raw.localStorage) hist = _safeParse(raw.localStorage.historicoTreinos);
        if (!pesos && raw.localStorage) {
            pesos = {};
            Object.keys(raw.localStorage).forEach(function(k) {
                if (BACKUP_CHAVES_SETS.test(k)) pesos[k] = raw.localStorage[k];
            });
            if (!Object.keys(pesos).length) pesos = null;
        }
    } else if (Array.isArray(raw.tipos)) {
        lista = raw.tipos; hist = raw.historico || null; pesos = raw.pesos || null;
    } else { return null; }

    lista = normalizarExercicios(lista);
    garantirIds(lista);
    var validos = lista.filter(function(t) { return t && Array.isArray(t.treinos); });
    if (!validos.length) return null;

    return {
        app: 'APP_Treinos',
        version: raw.versao || raw.version || 'legado',
        exportedAt: raw.data || raw.exportedAt || null,
        data: {
            workoutTypes: validos, history: hist || [], historyV2: histV2 || [], originalCopy: raw.copiaAntesV4,
            exerciseLibrary: bib || [], weeklySchedule: agenda || null,
            progressionSuggestions: progSug || null, progressionPrefill: progPref || null,
            sets: pesos || {}
        }
    };
}

// ─── Modal de prévia ─────────────────────────────────────────────────────────
function _mostrarPreviewImportacao(normalizado) {
    var d = normalizado.data;
    var tipos = Array.isArray(d.workoutTypes) ? d.workoutTypes : [];
    var nTipos = tipos.length, nTrein = 0, nEx = 0;
    tipos.forEach(function(t) {
        if (t && Array.isArray(t.treinos)) {
            nTrein += t.treinos.length;
            t.treinos.forEach(function(tr) { if (tr && Array.isArray(tr.exercicios)) nEx += tr.exercicios.length; });
        }
    });
    var nHist = _contarHistorico(d);
    var nBib  = Array.isArray(d.exerciseLibrary) ? d.exerciseLibrary.length : 0;
    var nMed  = Array.isArray(d.bodyMeasurements) ? d.bodyMeasurements.length : 0;
    var metas = (d.exerciseConfig && d.exerciseConfig.metas) || {};
    var nMetas = Object.keys(metas).reduce(function(n, t) { return n + Object.keys(metas[t]).length; }, 0);
    var nSets = Object.keys(d.sets || {}).length;
    var dataStr = normalizado.exportedAt ? new Date(normalizado.exportedAt).toLocaleString('pt-BR') : 'desconhecida';
    var curTipos = Array.isArray(todosTipos) ? todosTipos.length : 0;
    var curHist  = carregarHistoricoCompleto().length;

    function row(icon, lbl, val, isNum) {
        return '<div class="bkp-preview-row"><span class="bkp-preview-lbl">' + icon + ' ' + lbl + '</span>' +
            '<span class="bkp-preview-val' + (isNum ? ' bkp-preview-num' : '') + '">' + esc(String(val)) + '</span></div>';
    }

    var html =
        '<div class="modal-overlay" id="bkpPreviewOverlay">' +
        '<div class="modal-content bkp-preview-modal">' +
        '<div class="modal-header"><h2>📋 Prévia do Backup</h2><p>Revise os dados antes de importar</p></div>' +
        '<div class="bkp-preview-grid">' +
        row('📅', 'Data do backup',   dataStr, false) +
        row('🔢', 'Versão',           String(normalizado.version || '?'), false) +
        row('📁', 'Tipos de treino',   nTipos + (curTipos !== nTipos ? ' (atual: ' + curTipos + ')' : ''), true) +
        row('🏋️', 'Treinos',          nTrein, true) +
        row('💪', 'Exercícios',        nEx,    true) +
        row('📊', 'Histórico',         nHist + (curHist !== nHist ? ' (atual: ' + curHist + ')' : ''), true) +
        (nBib  ? row('📚', 'Biblioteca',   nBib  + ' exercícios', true) : '') +
        (nMed  ? row('📏', 'Medidas',      nMed  + ' registro(s)', true) : '') +
        (nMetas ? row('🎯', 'Metas',       nMetas + ' exercício(s)', true) : '') +
        (nSets ? row('⚖️',  'Séries/pesos', nSets + ' chaves',     true) : '') +
        '</div>' +
        '<div class="bkp-preview-aviso">🛡️ Um backup de segurança será criado automaticamente antes de qualquer alteração.</div>' +
        '<div class="bkp-mode-info">' +
        '<div class="bkp-mode-card"><strong>🔀 Mesclar</strong><small>Adiciona treinos, metas e registros novos. Mantém os dados existentes.</small></div>' +
        '<div class="bkp-mode-card"><strong>✅ Substituir</strong><small>Troca seus treinos e séries pelos do arquivo. Histórico, agenda e biblioteca só mudam se estiverem no arquivo.</small></div>' +
        '</div>' +
        '<div class="bkp-preview-actions">' +
        '<button class="bkp-preview-btn bkp-preview-btn--cancel"  onclick="_fecharPreviewImport()">✕ Cancelar</button>' +
        '<button class="bkp-preview-btn bkp-preview-btn--merge"   onclick="_confirmarImport(\'mesclar\')">🔀 Mesclar</button>' +
        '<button class="bkp-preview-btn bkp-preview-btn--replace" onclick="_confirmarImport(\'substituir\')">✅ Substituir tudo</button>' +
        '</div></div></div>';

    window._bkpPendente = normalizado;
    document.body.insertAdjacentHTML('beforeend', html);
    document.getElementById('bkpPreviewOverlay').addEventListener('click', function(e) {
        if (e.target === this) _fecharPreviewImport();
    });
}

function _fecharPreviewImport() {
    var el = document.getElementById('bkpPreviewOverlay');
    if (el) el.remove();
    window._bkpPendente = null;
    abrirBackup();
}

function _confirmarImport(modo) {
    var dados = window._bkpPendente;
    window._bkpPendente = null;
    var el = document.getElementById('bkpPreviewOverlay');
    if (el) el.remove();
    // Backup de segurança ANTES de qualquer alteração
    if (!_criarAutoBackup() &&
        !confirm('Sem espaço para o backup de segurança. Não será possível desfazer a importação.\n\nImportar mesmo assim?')) {
        abrirBackup();
        return;
    }
    _aplicarImportacao(dados, modo);
}

// ─── Aplicar importação ───────────────────────────────────────────────────────
function _aplicarImportacao(dados, modo) {
    var antes = Object.assign({}, localStorage); // para voltar atrás se algo falhar no meio
    try {
        if (modo === 'mesclar') _importarMesclar(dados);
        else _importarSubstituir(dados, modo === 'desfazer');
        salvarTodosOsTreinos();
        carregarTreinos();
        renderDashboard();
        nuvemAposImportar(dados);
        mostrarNotificacao('✅ Backup ' + (modo === 'mesclar' ? 'mesclado' : 'restaurado') + ' com sucesso!');
        setTimeout(abrirBackup, 400);
    } catch (err) {
        console.error('[backup] _aplicarImportacao:', err);
        localStorage.clear();
        Object.keys(antes).forEach(function(k) { localStorage.setItem(k, antes[k]); });
        carregarTreinosSalvos();
        tipoAtualIndex = 0;
        carregarTreinos();
        renderDashboard();
        mostrarNotificacao('❌ Falha na importação. Seus dados anteriores foram preservados.', 'error');
    }
}

/** exato = true apaga também o que não está no arquivo (desfazer a última importação). */
function _importarSubstituir(dados, exato) {
    var d = dados.data;
    Object.keys(localStorage).forEach(function(k) {
        if (BACKUP_CHAVES_SETS.test(k)) localStorage.removeItem(k);
    });
    localStorage.removeItem(SUBST_KEY);

    todosTipos.splice.apply(todosTipos, [0, todosTipos.length].concat(d.workoutTypes));
    tipoAtualIndex = 0; // o backup pode ter menos tipos que a lista atual

    Object.keys(BACKUP_CAMPOS).forEach(function(campo) {
        var valor = d[campo];
        var vazio = !valor || (Array.isArray(valor) && valor.length === 0);
        if (!vazio)     localStorage.setItem(BACKUP_CAMPOS[campo], JSON.stringify(valor));
        else if (exato) localStorage.removeItem(BACKUP_CAMPOS[campo]);
    });
    if (d.originalCopy && !localStorage.getItem(CHAVE_COPIA)) localStorage.setItem(CHAVE_COPIA, d.originalCopy);

    var sets = d.sets || {};
    Object.keys(sets).forEach(function(k) {
        if (BACKUP_CHAVES_SETS.test(k)) localStorage.setItem(k, sets[k]);
    });
    // Backups antigos: converte séries por exercício e chaves por índice
    importarSeriesV3(todosTipos);
    migrarChavesLegadas();
}

/** Quantos treinos há no histórico do backup, sem contar duas vezes os gravados em V1 e V2. */
function _contarHistorico(d) {
    var v2 = Array.isArray(d.historyV2) ? d.historyV2.filter(Boolean) : [];
    var v1 = Array.isArray(d.history)   ? d.history.filter(Boolean)   : [];
    return v2.length + v1.filter(function(h) {
        return !v2.some(function(r) { return _v1EhCopiaDe(h, r); });
    }).length;
}

/** Traz as séries de um treino novo, com os ids que ele ganhou aqui. */
function _mesclarSeries(sets, tipoOrigem, treinoOrigem, tipoDestino, treinoDestino, total) {
    ['sets_', 'peso_', 'series_', 'concluido_'].forEach(function(pfx) {
        for (var i = 0; i < total; i++) {
            var valor = sets[pfx + tipoOrigem + '_' + treinoOrigem + '_' + i];
            if (valor) localStorage.setItem(pfx + tipoDestino + '_' + treinoDestino + '_' + i, valor);
        }
    });
}

function _importarMesclar(dados) {
    var d = dados.data;
    var sets = d.sets || {};
    var chave = function(x) { return (x.nome || '').toLowerCase(); };
    var novoId = function(lista, id) {
        // Mesmo id com outro nome (item renomeado): sem id próprio, dividiriam as séries
        return lista.some(function(x) { return x.id === id; }) ? gerarId() : id;
    };
    var adicionarTreino = function(tipoAtual, tipoImpId, trImp) {
        var origem = trImp.id;
        trImp.id = novoId(tipoAtual.treinos, origem);
        tipoAtual.treinos.push(trImp);
        _mesclarSeries(sets, tipoImpId, origem, tipoAtual.id, trImp.id, (trImp.exercicios || []).length);
    };
    var idLocal = {}; // id do treino no arquivo → id aqui
    d.workoutTypes.forEach(function(tipoImp) {
        var tipoImpId = tipoImp.id;
        var tipoAtual = todosTipos.find(function(t) { return chave(t) === chave(tipoImp); });
        var treinosImp = tipoImp.treinos;
        if (!tipoAtual) {
            tipoAtual = Object.assign({}, tipoImp, { id: novoId(todosTipos, tipoImpId), treinos: [] });
            todosTipos.push(tipoAtual);
        }
        treinosImp.forEach(function(trImp) {
            var origem    = trImp.id;
            var existente = tipoAtual.treinos.find(function(t) { return chave(t) === chave(trImp); });
            if (!existente) adicionarTreino(tipoAtual, tipoImpId, trImp);
            idLocal[origem] = (existente || trImp).id;
        });
    });
    importarSeriesV3(todosTipos);

    // Histórico detalhado: junta e reordena (o app espera o mais recente primeiro)
    var v2 = carregarHistoricoV2();
    (Array.isArray(d.historyV2) ? d.historyV2 : []).forEach(function(r) {
        if (r && !v2.some(function(h) { return h.id === r.id; })) v2.push(r);
    });
    var hora = function(h) { return h.startedAt || h.date || ''; };
    v2.sort(function(a, b) { return hora(a) < hora(b) ? 1 : hora(a) > hora(b) ? -1 : 0; });
    localStorage.setItem(HIST_V2_KEY, JSON.stringify(v2.slice(0, HIST_V2_MAX)));

    // Histórico antigo
    var v1 = carregarHistoricoV1();
    var chavesV1 = {};
    v1.forEach(function(h) { chavesV1[_v1Normalizar(h)._v1Key] = true; });
    (Array.isArray(d.history) ? d.history : []).forEach(function(h) {
        if (h && !chavesV1[_v1Normalizar(h)._v1Key]) v1.push(h);
    });
    v1.sort(function(a, b) { return (_v1ParseData(b.data) || 0) - (_v1ParseData(a.data) || 0); });
    localStorage.setItem('marceloHistorico', JSON.stringify(v1));

    // Metas, descansos e anotações: só o que ainda não foi definido aqui
    var cfgImp = d.exerciseConfig || {};
    var cfg    = carregarConfigExercicios();
    Object.keys(cfgImp.metas || {}).forEach(function(id) {
        if (idLocal[id]) cfg.metas[idLocal[id]] = Object.assign({}, cfgImp.metas[id], cfg.metas[idLocal[id]]);
    });
    cfg.geral = Object.assign({}, cfgImp.geral, cfg.geral);
    salvarConfigExercicios(cfg);

    // Medidas: um registro por dia
    var medidas = carregarMedidas();
    (Array.isArray(d.bodyMeasurements) ? d.bodyMeasurements : []).forEach(function(m) {
        if (m && !medidas.some(function(x) { return x.date === m.date; })) medidas.push(m);
    });
    salvarMedidas(medidas);

    // Biblioteca: mescla por id
    if (Array.isArray(d.exerciseLibrary) && d.exerciseLibrary.length) {
        var bibAtual = _safeParse(localStorage.getItem('marceloBibliotecaExercicios')) || [];
        var idsExist = {};
        bibAtual.forEach(function(ex) { idsExist[ex.id] = true; });
        d.exerciseLibrary.forEach(function(ex) { if (!idsExist[ex.id]) { bibAtual.push(ex); idsExist[ex.id] = true; } });
        localStorage.setItem('marceloBibliotecaExercicios', JSON.stringify(bibAtual));
    }
    // Agenda, progressão e séries dos treinos que já existem NÃO sobrescrevem em modo mesclar
}

// ─── Erro amigável ────────────────────────────────────────────────────────────
function _mostrarErroBkp(msg) {
    var html =
        '<div class="modal-overlay" id="bkpErroOverlay">' +
        '<div class="modal-content" style="max-width:400px">' +
        '<div class="modal-header"><h2>❌ Arquivo Inválido</h2></div>' +
        '<p class="bkp-erro-msg">' + esc(msg) + '</p>' +
        '<button onclick="document.getElementById(\'bkpErroOverlay\').remove();abrirBackup();" ' +
        'class="bkp-preview-btn bkp-preview-btn--replace" style="width:100%;justify-content:center">Fechar</button>' +
        '</div></div>';
    document.body.insertAdjacentHTML('beforeend', html);
}

// ─── Helper ───────────────────────────────────────────────────────────────────
function _safeParse(str) {
    try { return str ? JSON.parse(str) : null; } catch (e) { return null; }
}
