// =============================================
//  META, DESCANSO E ANOTAÇÃO POR EXERCÍCIO
//  Meta (séries x reps): vale por treino, porque o mesmo exercício pode ter
//  metas diferentes em cada um. Descanso e anotação: valem pelo nome.
//  localStorage key: marceloConfigExercicios
//    { metas: { [treinoId]: { [nome]: { series, reps } } },
//      geral: { [nome]: { descanso, nota } } }
//  Dependências: utils.js, storage.js, series.js
// =============================================

var CFG_EX_KEY = 'marceloConfigExercicios';

function carregarConfigExercicios() {
    var c = null;
    try { c = JSON.parse(localStorage.getItem(CFG_EX_KEY)); } catch(e) {}
    c = c || {};
    return { metas: c.metas || {}, geral: c.geral || {} };
}

function salvarConfigExercicios(config) {
    localStorage.setItem(CFG_EX_KEY, JSON.stringify(config));
    nuvemAgendar();
}

/** Meta definida pelo usuário, ou null. */
function metaExercicio(treinoId, nome) {
    return (carregarConfigExercicios().metas[treinoId] || {})[nome] || null;
}

/** Junta o que o usuário definiu com os padrões da biblioteca. */
function configExercicio(treinoId, ex) {
    var nome  = exNome(ex);
    var lib   = (ex && typeof ex === 'object') ? ex : {};
    var meta  = metaExercicio(treinoId, nome);
    var geral = carregarConfigExercicios().geral[nome] || {};
    return {
        temMeta:  !!meta,
        series:   meta ? meta.series : (lib.defaultSets || 0),
        reps:     meta ? meta.reps   : (lib.defaultReps || ''),
        descanso: geral.descanso || lib.defaultRestSeconds || 0,
        nota:     geral.nota !== undefined ? geral.nota : (lib.notes || '')
    };
}

/** "12" → 12; faixa ("8-12") ou tempo → 0, porque não há um número único a preencher. */
function _repsFixas(reps) {
    return /^\d+$/.test(String(reps || '').trim()) ? parseInt(reps) : 0;
}

/** Deixa as séries prontas para o treino. Não mexe em exercício já começado. */
function prepararSeries(sets, cfg) {
    if (sets.some(function(s) { return s.completed; })) return sets;
    var vazio = sets.length === 1 && !sets[0].weight && !sets[0].reps;
    sets = sets.map(function(s) { return { weight: s.weight || 0, reps: s.reps || 0, completed: false }; });
    if (cfg.temMeta || vazio) {
        while (sets.length < cfg.series) sets.push(Object.assign({}, sets[sets.length - 1]));
    }
    var fixas = cfg.temMeta ? _repsFixas(cfg.reps) : 0;
    if (fixas) sets.forEach(function(s) { if (!s.reps) s.reps = fixas; });
    return sets;
}

/** Leva meta, descanso e anotação junto quando o exercício é renomeado. */
function renomearConfigExercicio(treinoId, antigo, novo) {
    if (antigo === novo) return;
    var c = carregarConfigExercicios();
    var metas = c.metas[treinoId] || {};
    if (metas[antigo] && !metas[novo]) metas[novo] = metas[antigo];
    delete metas[antigo];
    // Outros treinos ainda podem usar o nome antigo: copia em vez de mover
    if (c.geral[antigo] && !c.geral[novo]) c.geral[novo] = c.geral[antigo];
    salvarConfigExercicios(c);
}

function formatarDescanso(seg) {
    var m = Math.floor(seg / 60), s = seg % 60;
    return m ? m + 'min' + (s ? ' ' + s + 's' : '') : s + 's';
}

/** Linha com meta, descanso, recorde e o botão de ajuste, no cartão do exercício. */
function criarLinhaConfigExercicio(exercicio, exercicioIdx, tipoIndex, treinoIndex) {
    var cfg     = configExercicio(obterIds(tipoIndex, treinoIndex).treinoId, exercicio);
    var recorde = recordeAtual(exNome(exercicio));
    var linha   = document.createElement('div');
    linha.className = 'ex-config';

    var chip = function(texto, id) {
        var el = document.createElement('span');
        el.className = 'ex-chip';
        if (id) el.id = id;
        el.textContent = texto;
        linha.appendChild(el);
    };
    if (cfg.series && cfg.reps) chip('🎯 ' + cfg.series + 'x' + cfg.reps);
    if (cfg.descanso)           chip('⏱ ' + formatarDescanso(cfg.descanso));
    if (recorde)                chip('🏆 ' + formatarKg(recorde), 'recorde_' + exercicioIdx);

    var btn = document.createElement('button');
    btn.className = 'ex-btn-config';
    btn.textContent = cfg.temMeta || cfg.nota ? '⚙️ Ajustar' : '⚙️ Definir meta';
    btn.onclick = function() { abrirConfigExercicio(exercicioIdx, tipoIndex, treinoIndex); };
    linha.appendChild(btn);
    return linha;
}

function abrirConfigExercicio(exercicioIdx, tipoIndex, treinoIndex) {
    var ex  = _exercicioNaSessao(tipoIndex, treinoIndex, exercicioIdx);
    var cfg = configExercicio(obterIds(tipoIndex, treinoIndex).treinoId, ex);

    var modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modal-config-ex';
    modal.style.zIndex = '2100';
    modal.addEventListener('click', function(e) { if (e.target === modal) modal.remove(); });
    modal.innerHTML =
        '<div class="modal-content form-compacto">' +
            '<div class="modal-header"><h2>🎯 Meta do exercício</h2><p>' + esc(exNome(ex)) + '</p></div>' +
            '<div class="form-linha">' +
                '<label>Séries<input type="number" inputmode="numeric" min="1" max="20" id="cfg-series" placeholder="4" value="' + esc(cfg.series || '') + '"></label>' +
                '<label>Repetições<input type="text" id="cfg-reps" placeholder="12 ou 8-12" value="' + esc(cfg.reps) + '"></label>' +
            '</div>' +
            '<label>Descanso em segundos<input type="number" inputmode="numeric" min="5" max="600" id="cfg-descanso" placeholder="' + tempoDescansoSalvo() + '" value="' + esc(cfg.descanso || '') + '"></label>' +
            '<label>Anotação<textarea id="cfg-nota" rows="3" placeholder="Ex.: banco no furo 4, dor no ombro direito">' + esc(cfg.nota) + '</textarea></label>' +
            '<p class="form-ajuda">A meta vale só neste treino. Descanso e anotação valem para este exercício em todos os treinos. Para tirar a meta, deixe séries e repetições vazias.</p>' +
            '<div class="form-actions">' +
                '<button class="btn-salvar" onclick="salvarConfigDoModal(' + exercicioIdx + ',' + tipoIndex + ',' + treinoIndex + ')">💾 Salvar</button>' +
                '<button class="btn-cancelar" onclick="document.getElementById(\'modal-config-ex\').remove()">Cancelar</button>' +
            '</div>' +
        '</div>';
    document.body.appendChild(modal);
}

function salvarConfigDoModal(exercicioIdx, tipoIndex, treinoIndex) {
    var valor    = function(id) { return document.getElementById(id).value.trim(); };
    var series   = parseInt(valor('cfg-series')) || 0;
    var reps     = valor('cfg-reps').replace(/\s*(-|–|a)\s*/i, '-');
    var descanso = parseInt(valor('cfg-descanso')) || 0;

    if (!!series !== !!reps) return mostrarNotificacao('⚠️ Preencha séries e repetições', 'warning');
    if (series && (series < 1 || series > 20)) return mostrarNotificacao('⚠️ Use de 1 a 20 séries', 'warning');
    if (reps && !/^\d{1,3}(-\d{1,3})?$/.test(reps)) return mostrarNotificacao('⚠️ Repetições: use 12 ou 8-12', 'warning');
    if (descanso && (descanso < 5 || descanso > 600)) return mostrarNotificacao('⚠️ Descanso: de 5 a 600 segundos', 'warning');

    var ids  = obterIds(tipoIndex, treinoIndex);
    var ex   = _exercicioNaSessao(tipoIndex, treinoIndex, exercicioIdx);
    var nome = exNome(ex);
    var c    = carregarConfigExercicios();
    var anterior = metaExercicio(ids.treinoId, nome);

    c.metas[ids.treinoId] = c.metas[ids.treinoId] || {};
    if (series) c.metas[ids.treinoId][nome] = { series: series, reps: reps };
    else delete c.metas[ids.treinoId][nome];
    c.geral[nome] = { descanso: descanso, nota: valor('cfg-nota') };
    salvarConfigExercicios(c);

    // Meta nova: ajusta as linhas na hora, se o exercício ainda não começou
    var sets = loadSets(ids.tipoId, ids.treinoId, exercicioIdx);
    if (series && !sets.some(function(s) { return s.completed; })) {
        var repsAntes = anterior ? _repsFixas(anterior.reps) : 0;
        sets = sets.slice(0, series);
        sets.forEach(function(s) { if (s.reps === repsAntes) s.reps = 0; });
        saveSets(ids.tipoId, ids.treinoId, exercicioIdx, sets);
    }

    document.getElementById('modal-config-ex').remove();
    var item = document.getElementById('exItem_' + exercicioIdx);
    if (item) item.replaceWith(renderExercicioComSeries(ex, exercicioIdx, tipoIndex, treinoIndex));
    mostrarNotificacao('✅ Exercício ajustado!');
}
