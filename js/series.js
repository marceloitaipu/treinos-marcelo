// =============================================
//  CONTROLE DE SÉRIES POR EXERCÍCIO
//  Cada exercício tem N séries com peso e repetições individuais.
//  localStorage key: sets_<tipoId>_<treinoId>_<exercicioIdx>
//  Formato: [{weight:number, reps:number, completed:boolean}, ...]
//  Dependências: utils.js, storage.js
// =============================================

// -------- STORAGE --------

function setsKey(tipoId, treinoId, exercicioIdx) {
    return 'sets_' + tipoId + '_' + treinoId + '_' + exercicioIdx;
}

/**
 * Carrega séries de um exercício.
 * Se não existir dados novos, tenta migrar dos campos legados
 * (peso_, series_, concluido_) para o novo formato.
 */
function loadSets(tipoId, treinoId, exercicioIdx) {
    var raw = localStorage.getItem(setsKey(tipoId, treinoId, exercicioIdx));
    if (raw) {
        try { return JSON.parse(raw); } catch(e) {}
    }
    // Migração de dados legados
    var pesoLeg  = parseFloat(localStorage.getItem('peso_'      + tipoId + '_' + treinoId + '_' + exercicioIdx)) || 0;
    var serLeg   = parseInt(localStorage.getItem('series_'    + tipoId + '_' + treinoId + '_' + exercicioIdx)) || 0;
    var concLeg  = localStorage.getItem('concluido_' + tipoId + '_' + treinoId + '_' + exercicioIdx) === 'true';

    if (pesoLeg > 0 || serLeg > 0 || concLeg) {
        var n = Math.max(1, serLeg);
        var migrated = [];
        for (var k = 0; k < n; k++) {
            migrated.push({ weight: pesoLeg, reps: 0, completed: concLeg });
        }
        saveSets(tipoId, treinoId, exercicioIdx, migrated);
        return migrated;
    }
    // Sem dados anteriores: começa com 1 série vazia
    return [{ weight: 0, reps: 0, completed: false }];
}

function saveSets(tipoId, treinoId, exercicioIdx, sets) {
    localStorage.setItem(setsKey(tipoId, treinoId, exercicioIdx), JSON.stringify(sets));
}

function clearSets(tipoId, treinoId, exercicioIdx) {
    localStorage.removeItem(setsKey(tipoId, treinoId, exercicioIdx));
    localStorage.removeItem('peso_'      + tipoId + '_' + treinoId + '_' + exercicioIdx);
    localStorage.removeItem('series_'   + tipoId + '_' + treinoId + '_' + exercicioIdx);
    localStorage.removeItem('concluido_' + tipoId + '_' + treinoId + '_' + exercicioIdx);
}

/** Desmarca as séries após finalizar, mantendo peso e reps para a próxima sessão. */
function desmarcarSeries(tipoId, treinoId, totalExercicios) {
    for (var i = 0; i < totalExercicios; i++) {
        var sets = loadSets(tipoId, treinoId, i);
        if (!sets.some(function(s) { return s.completed; })) continue;
        sets.forEach(function(s) { s.completed = false; });
        saveSets(tipoId, treinoId, i, sets);
        localStorage.removeItem('concluido_' + tipoId + '_' + treinoId + '_' + i);
    }
}

/**
 * Realinha as séries salvas quando a lista de exercícios é editada.
 * origens[novoIdx] = índice antigo do exercício, ou null se for novo.
 */
function remapearSeries(tipoId, treinoId, totalAntigo, origens) {
    var antigas = [];
    for (var i = 0; i < totalAntigo; i++) {
        antigas.push(loadSets(tipoId, treinoId, i));
        clearSets(tipoId, treinoId, i);
    }
    origens.forEach(function(origem, novoIdx) {
        if (origem !== null && antigas[origem]) saveSets(tipoId, treinoId, novoIdx, antigas[origem]);
    });
}

// -------- CÁLCULO DE VOLUME --------

function calcSetVolume(set) {
    var w = parseFloat(set.weight) || 0;
    var r = parseInt(set.reps) || 0;
    return w * r;
}

function calcExerciseSummary(sets) {
    var completed = sets.filter(function(s) { return s.completed; });
    var totalReps = completed.reduce(function(a, s) { return a + (parseInt(s.reps) || 0); }, 0);
    var volume    = completed.reduce(function(a, s) { return a + calcSetVolume(s); }, 0);
    return {
        completedCount: completed.length,
        totalSets: sets.length,
        totalReps: totalReps,
        volume: volume
    };
}

function formatSetVol(set) {
    return histFormatVolume(calcSetVolume(set));
}

// -------- HISTÓRICO — BUSCA ÚLTIMO TREINO --------

function getLastSetsForExercise(exercicioNome, treinoNome) {
    // Usa o histórico V2 (mais recente primeiro); só séries realmente feitas
    var hist = carregarHistoricoV2();
    function buscar(mesmoTreino) {
        for (var i = 0; i < hist.length; i++) {
            if (mesmoTreino && hist[i].workoutName !== treinoNome) continue;
            var exercicios = hist[i].exercises || [];
            for (var j = 0; j < exercicios.length; j++) {
                if (exercicios[j].name !== exercicioNome) continue;
                var feitas = (exercicios[j].sets || []).filter(function(s) { return s.completed; });
                if (feitas.length > 0) {
                    return feitas.map(function(s) {
                        return { weight: s.weight || 0, reps: s.reps || 0, completed: false };
                    });
                }
            }
        }
        return null;
    }
    // Prefere o mesmo treino; senão, o mesmo exercício em qualquer treino
    return buscar(true) || buscar(false);
}

/** Coleta as séries de todos os exercícios para salvar no histórico. */
function coletarDadosSeries(tipoIndex, treinoIndex, exercicios) {
    var _ids = obterIds(tipoIndex, treinoIndex);
    return exercicios.map(function(ex, i) {
        var sets = loadSets(_ids.tipoId, _ids.treinoId, i);
        return { name: exNome(ex), sets: sets }; // exNome() suporta string ou objeto
    });
}

// -------- RENDERIZAÇÃO --------

/**
 * Cria e retorna o elemento DOM completo para um exercício com séries.
 * Usa document.createElement para evitar XSS em nomes de exercícios.
 */
function renderExercicioComSeries(exercicio, exercicioIdx, tipoIndex, treinoIndex) {
    var _ids  = obterIds(tipoIndex, treinoIndex);
    var nomeEx = exNome(exercicio); // suporta string ou objeto de biblioteca

    // Meta do usuário ou padrão da biblioteca: séries e reps já prontas
    var cfg  = configExercicio(_ids.treinoId, exercicio);
    var sets = prepararSeries(loadSets(_ids.tipoId, _ids.treinoId, exercicioIdx), cfg);
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, sets);

    // Aplicar peso pré-preenchido (carga sugerida aceita pelo usuário)
    if (typeof progGetPrefill === 'function') {
        var _prefillKg = progGetPrefill(nomeEx);
        // Vale também sobre o peso do treino passado; só não mexe em treino já começado
        if (_prefillKg && !sets.some(function(s) { return s.completed; })) {
            sets = sets.map(function(s) { return { weight: _prefillKg, reps: s.reps || 0, completed: s.completed }; });
            saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, sets);
            progClearPrefill(nomeEx);
        }
    }

    var wrapper = document.createElement('div');
    wrapper.className = 'exercicio-item';
    wrapper.id = 'exItem_' + exercicioIdx;
    wrapper.dataset.exercicio = exercicioIdx;
    // Garante layout correto independente de CSS em cache
    wrapper.style.cssText = 'display:flex!important;flex-direction:column!important;gap:8px;width:100%;box-sizing:border-box;';

    // Header: nome + badge de grupo (se biblioteca) + botão concluir
    // _mob: aplica layout mobile via JS para não depender do CSS em cache no SW
    var _mob = window.innerWidth <= 600;
    var headerDiv = document.createElement('div');
    headerDiv.className = 'ex-header';
    headerDiv.style.cssText = 'display:flex;flex-wrap:wrap;align-items:' +
        (_mob ? 'flex-start' : 'center') +
        ';gap:' + (_mob ? '4px 8px' : '8px') +
        ';width:100%;min-width:0;';

    var nomeSpan = document.createElement('span');
    nomeSpan.className = 'exercicio-nome';
    nomeSpan.textContent = nomeEx; // textContent — sem risco de XSS
    nomeSpan.style.cssText = (_mob
        ? 'flex:0 0 100%;width:100%;font-size:0.93em;line-height:1.35;margin-bottom:2px;'
        : 'flex:1;') +
        'min-width:0;word-break:normal;overflow-wrap:break-word;';
    headerDiv.appendChild(nomeSpan);

    // Badge de grupo muscular para exercícios da biblioteca
    if (typeof exercicio === 'object' && exercicio !== null && exercicio._libId && exercicio.muscleGroup) {
        var grupoBadge = document.createElement('span');
        grupoBadge.className = 'ex-grupo-badge';
        var cor = (typeof _bibGrupoCores !== 'undefined' && _bibGrupoCores[exercicio.muscleGroup])
            ? _bibGrupoCores[exercicio.muscleGroup] : '#94A3B8';
        grupoBadge.style.cssText = 'color:' + cor + ';border-color:' + cor + '55;background:' + cor + '18';
        grupoBadge.textContent = exercicio.muscleGroup;
        headerDiv.appendChild(grupoBadge);
    }

    // Badge de substituição (se este exercício já foi substituído nesta sessão)
    if (_sessionSubstitutions[exercicioIdx]) {
        var subBadge = document.createElement('span');
        subBadge.className = 'ex-substituido-badge';
        subBadge.id = 'subBadge_' + exercicioIdx;
        subBadge.title = 'Substituído: ' + exNome(_sessionSubstitutions[exercicioIdx].originalExercicio);
        subBadge.textContent = '🔄 Substituído';
        headerDiv.appendChild(subBadge);
    }

    // Botão Substituir
    var btnSubst = document.createElement('button');
    btnSubst.className = 'btn-substituir';
    btnSubst.id = 'btnSubst_' + exercicioIdx;
    btnSubst.textContent = '🔄 Substituir';
    btnSubst.title = 'Substituir este exercício por outro';
    (function(ei, exObj, ti, tri) {
        btnSubst.onclick = function() { abrirModalSubstituicao(ei, exObj, ti, tri); };
    })(exercicioIdx, exercicio, tipoIndex, treinoIndex);
    headerDiv.appendChild(btnSubst);

    var btnConcluir = document.createElement('button');
    btnConcluir.className = 'btn-ex-concluir';
    btnConcluir.id = 'btnExConcluir_' + exercicioIdx;
    btnConcluir.textContent = 'Concluir';
    (function(ei) {
        btnConcluir.onclick = function() { toggleExercicioConcluido(tipoIndex, treinoIndex, ei); };
    })(exercicioIdx);

    headerDiv.appendChild(btnConcluir);
    wrapper.appendChild(headerDiv);

    wrapper.appendChild(criarLinhaConfigExercicio(exercicio, exercicioIdx, tipoIndex, treinoIndex));

    if (cfg.nota) {
        var notesDiv = document.createElement('div');
        notesDiv.className = 'ex-notes-session';
        notesDiv.textContent = cfg.nota;
        wrapper.appendChild(notesDiv);
    }

    // Sugestão de progressão inline (se houver registro anterior)
    if (typeof progInlineEl === 'function') {
        var _progEl = progInlineEl(nomeEx);
        if (_progEl) wrapper.appendChild(_progEl);
    }

    // Container das séries
    var setsContainer = document.createElement('div');
    setsContainer.className = 'sets-container';
    setsContainer.id = 'setsContainer_' + exercicioIdx;
    sets.forEach(function(set, si) {
        setsContainer.appendChild(createSetRow(tipoIndex, treinoIndex, exercicioIdx, si, set));
    });
    wrapper.appendChild(setsContainer);

    // Ações: + Série e Copiar último
    var actionsDiv = document.createElement('div');
    actionsDiv.className = 'sets-actions';

    var btnAdd = document.createElement('button');
    btnAdd.className = 'btn-add-set';
    btnAdd.textContent = '+ S\u00e9rie';
    (function(ei) {
        btnAdd.onclick = function() { adicionarSerie(tipoIndex, treinoIndex, ei); };
    })(exercicioIdx);

    var btnCopyLast = document.createElement('button');
    btnCopyLast.className = 'btn-copy-last';
    btnCopyLast.textContent = '\ud83d\udccb \u00daltimo treino';
    btnCopyLast.title = 'Copiar s\u00e9ries do \u00faltimo treino deste exerc\u00edcio';
    (function(ei, eName) {
        btnCopyLast.onclick = function() { copiarUltimoTreino(tipoIndex, treinoIndex, ei, eName); };
    })(exercicioIdx, nomeEx);

    actionsDiv.appendChild(btnAdd);
    actionsDiv.appendChild(btnCopyLast);
    wrapper.appendChild(actionsDiv);

    // Resumo do exercício
    var summaryDiv = document.createElement('div');
    summaryDiv.className = 'ex-summary';
    summaryDiv.id = 'exSummary_' + exercicioIdx;
    wrapper.appendChild(summaryDiv);

    atualizarResumoExercicio(exercicioIdx, sets);
    atualizarEstadoConcluido(exercicioIdx, sets);

    return wrapper;
}

function _exercicioNaSessao(tipoIndex, treinoIndex, exercicioIdx) {
    return exercicioDaSessao(todosTipos[tipoIndex].treinos[treinoIndex].exercicios[exercicioIdx], exercicioIdx);
}

function _configNaSessao(tipoIndex, treinoIndex, exercicioIdx) {
    return configExercicio(obterIds(tipoIndex, treinoIndex).treinoId, _exercicioNaSessao(tipoIndex, treinoIndex, exercicioIdx));
}

function createSetRow(tipoIndex, treinoIndex, exercicioIdx, setIdx, set) {
    var row = document.createElement('div');
    row.className = 'set-row' + (set.completed ? ' set-completed' : '');
    row.id = 'setRow_' + exercicioIdx + '_' + setIdx;

    // Número da série
    var numSpan = document.createElement('span');
    numSpan.className = 'set-num';
    numSpan.textContent = setIdx + 1;

    // Input peso
    var wInput = document.createElement('input');
    wInput.type = 'number';
    wInput.className = 'set-input set-weight';
    wInput.id = 'setW_' + exercicioIdx + '_' + setIdx;
    wInput.placeholder = 'kg';
    wInput.min = '0';
    wInput.step = '0.5';
    if (set.weight > 0) wInput.value = set.weight;
    (function(ei, si) {
        wInput.onchange = function() { onSetChange(tipoIndex, treinoIndex, ei, si, 'weight', this.value); };
    })(exercicioIdx, setIdx);

    // Unidade kg
    var unitKg = document.createElement('span');
    unitKg.className = 'set-unit';
    unitKg.textContent = 'kg';

    // Botão copiar peso da série anterior
    var btnCopyPrev = null;
    if (setIdx > 0) {
        btnCopyPrev = document.createElement('button');
        btnCopyPrev.className = 'set-btn-copy-prev';
        btnCopyPrev.title = 'Copiar peso e reps da s\u00e9rie anterior';
        btnCopyPrev.textContent = '\u2191';
        (function(ei, si) {
            btnCopyPrev.onclick = function() { copiarPesoAnterior(tipoIndex, treinoIndex, ei, si); };
        })(exercicioIdx, setIdx);
    }

    // Input reps
    var rInput = document.createElement('input');
    rInput.type = 'number';
    rInput.className = 'set-input set-reps';
    rInput.id = 'setR_' + exercicioIdx + '_' + setIdx;
    rInput.placeholder = _configNaSessao(tipoIndex, treinoIndex, exercicioIdx).reps || 'reps';
    rInput.min = '0';
    rInput.step = '1';
    if (set.reps > 0) rInput.value = set.reps;
    (function(ei, si) {
        rInput.onchange = function() { onSetChange(tipoIndex, treinoIndex, ei, si, 'reps', this.value); };
    })(exercicioIdx, setIdx);

    // Volume da série
    var volSpan = document.createElement('span');
    volSpan.className = 'set-vol';
    volSpan.id = 'setVol_' + exercicioIdx + '_' + setIdx;
    volSpan.textContent = formatSetVol(set);

    // Botão marcar série concluída
    var btnDone = document.createElement('button');
    btnDone.className = 'set-btn-done' + (set.completed ? ' done' : '');
    btnDone.id = 'setBtnDone_' + exercicioIdx + '_' + setIdx;
    btnDone.title = set.completed ? 'Desmarcar s\u00e9rie' : 'Marcar s\u00e9rie como feita';
    btnDone.textContent = '\u2713';
    (function(ei, si) {
        btnDone.onclick = function() { toggleSerieConcluida(tipoIndex, treinoIndex, ei, si); };
    })(exercicioIdx, setIdx);

    // Botão remover série
    var btnDel = document.createElement('button');
    btnDel.className = 'set-btn-del';
    btnDel.title = 'Remover s\u00e9rie';
    btnDel.textContent = '\u00d7';
    (function(ei, si) {
        btnDel.onclick = function() { removerSerie(tipoIndex, treinoIndex, ei, si); };
    })(exercicioIdx, setIdx);

    row.appendChild(numSpan);
    row.appendChild(wInput);
    row.appendChild(unitKg);
    if (btnCopyPrev) row.appendChild(btnCopyPrev);
    row.appendChild(rInput);
    row.appendChild(volSpan);
    row.appendChild(btnDone);
    row.appendChild(btnDel);

    return row;
}

// -------- EVENT HANDLERS --------

function onSetChange(tipoIndex, treinoIndex, exercicioIdx, setIdx, field, value) {
    var _ids = obterIds(tipoIndex, treinoIndex);
    var sets = loadSets(_ids.tipoId, _ids.treinoId, exercicioIdx);
    if (!sets[setIdx]) return;

    if (field === 'weight') {
        var w = parseFloat(value);
        sets[setIdx].weight = (isNaN(w) || w < 0) ? 0 : w;
    } else if (field === 'reps') {
        var r = parseInt(value);
        sets[setIdx].reps = (isNaN(r) || r < 0) ? 0 : r;
    }
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, sets);

    var volEl = document.getElementById('setVol_' + exercicioIdx + '_' + setIdx);
    if (volEl) volEl.textContent = formatSetVol(sets[setIdx]);
    atualizarResumoExercicio(exercicioIdx, sets);
    if (sets[setIdx].completed) {
        verificarRecorde(exNome(_exercicioNaSessao(tipoIndex, treinoIndex, exercicioIdx)), sets[setIdx].weight, exercicioIdx);
    }
}

function toggleSerieConcluida(tipoIndex, treinoIndex, exercicioIdx, setIdx) {
    var _ids = obterIds(tipoIndex, treinoIndex);
    var sets = loadSets(_ids.tipoId, _ids.treinoId, exercicioIdx);
    if (!sets[setIdx]) return;

    sets[setIdx].completed = !sets[setIdx].completed;
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, sets);

    var row = document.getElementById('setRow_' + exercicioIdx + '_' + setIdx);
    var btn = document.getElementById('setBtnDone_' + exercicioIdx + '_' + setIdx);
    if (row) row.classList.toggle('set-completed', sets[setIdx].completed);
    if (btn) {
        btn.classList.toggle('done', sets[setIdx].completed);
        btn.title = sets[setIdx].completed ? 'Desmarcar s\u00e9rie' : 'Marcar s\u00e9rie como feita';
    }

    atualizarResumoExercicio(exercicioIdx, sets);
    atualizarEstadoConcluido(exercicioIdx, sets);

    // Auto-iniciar timer de descanso ao concluir uma série
    if (sets[setIdx].completed) {
        var descanso = _configNaSessao(tipoIndex, treinoIndex, exercicioIdx).descanso || tempoDescansoSalvo();
        iniciarDescanso(descanso);
        var nome = exNome(_exercicioNaSessao(tipoIndex, treinoIndex, exercicioIdx));
        if (!verificarRecorde(nome, sets[setIdx].weight, exercicioIdx)) {
            mostrarNotificacao('\u23f1\ufe0f Descanso: ' + formatarDescanso(descanso));
        }
    }
}

function toggleExercicioConcluido(tipoIndex, treinoIndex, exercicioIdx) {
    var _ids  = obterIds(tipoIndex, treinoIndex);
    var sets  = loadSets(_ids.tipoId, _ids.treinoId, exercicioIdx);
    var item  = document.getElementById('exItem_' + exercicioIdx);
    var btn   = document.getElementById('btnExConcluir_' + exercicioIdx);
    if (!item) return;

    var jaFeito = item.classList.contains('concluido');
    sets.forEach(function(s) { s.completed = !jaFeito; });
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, sets);

    item.classList.toggle('concluido', !jaFeito);
    if (btn) {
        btn.classList.toggle('concluido', !jaFeito);
        btn.textContent = !jaFeito ? '\u2713 Feito' : 'Concluir';
    }

    var container = document.getElementById('setsContainer_' + exercicioIdx);
    if (container) {
        container.querySelectorAll('.set-row').forEach(function(setRow) {
            setRow.classList.toggle('set-completed', !jaFeito);
            var btnDone = setRow.querySelector('.set-btn-done');
            if (btnDone) btnDone.classList.toggle('done', !jaFeito);
        });
    }
    atualizarResumoExercicio(exercicioIdx, sets);
    var maior = Math.max.apply(null, sets.map(function(s) { return s.weight || 0; }));
    if (!jaFeito && verificarRecorde(exNome(_exercicioNaSessao(tipoIndex, treinoIndex, exercicioIdx)), maior, exercicioIdx)) return;
    mostrarNotificacao(jaFeito ? '\u21a9\ufe0f Exerc\u00edcio desmarcado' : '\u2705 Exerc\u00edcio conclui\u0301do!');
}

function adicionarSerie(tipoIndex, treinoIndex, exercicioIdx) {
    var _ids = obterIds(tipoIndex, treinoIndex);
    var sets = loadSets(_ids.tipoId, _ids.treinoId, exercicioIdx);
    var last = sets[sets.length - 1];
    var novo = {
        weight: last ? (last.weight || 0) : 0,
        reps:   last ? (last.reps   || 0) : 0,
        completed: false
    };
    sets.push(novo);
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, sets);

    var container = document.getElementById('setsContainer_' + exercicioIdx);
    if (container) {
        container.appendChild(createSetRow(tipoIndex, treinoIndex, exercicioIdx, sets.length - 1, novo));
    }
    atualizarResumoExercicio(exercicioIdx, sets);
}

function removerSerie(tipoIndex, treinoIndex, exercicioIdx, setIdx) {
    var _ids = obterIds(tipoIndex, treinoIndex);
    var sets = loadSets(_ids.tipoId, _ids.treinoId, exercicioIdx);
    if (sets.length <= 1) {
        mostrarNotificacao('\u26a0\ufe0f M\u00ednimo de 1 s\u00e9rie por exerc\u00edcio', 'warning');
        return;
    }
    sets.splice(setIdx, 1);
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, sets);

    rerenderSetsContainer(tipoIndex, treinoIndex, exercicioIdx, sets);
    atualizarResumoExercicio(exercicioIdx, sets);
    atualizarEstadoConcluido(exercicioIdx, sets);
}

function copiarPesoAnterior(tipoIndex, treinoIndex, exercicioIdx, setIdx) {
    if (setIdx === 0) return;
    var _ids = obterIds(tipoIndex, treinoIndex);
    var sets = loadSets(_ids.tipoId, _ids.treinoId, exercicioIdx);
    if (!sets[setIdx - 1] || !sets[setIdx]) return;

    sets[setIdx].weight = sets[setIdx - 1].weight;
    sets[setIdx].reps   = sets[setIdx - 1].reps;
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, sets);

    var wInput = document.getElementById('setW_' + exercicioIdx + '_' + setIdx);
    var rInput = document.getElementById('setR_' + exercicioIdx + '_' + setIdx);
    var volEl  = document.getElementById('setVol_' + exercicioIdx + '_' + setIdx);
    if (wInput) wInput.value = sets[setIdx].weight || '';
    if (rInput) rInput.value = sets[setIdx].reps   || '';
    if (volEl)  volEl.textContent = formatSetVol(sets[setIdx]);

    atualizarResumoExercicio(exercicioIdx, sets);
    mostrarNotificacao('\u2191 Peso e reps copiados da s\u00e9rie anterior');
}

function copiarUltimoTreino(tipoIndex, treinoIndex, exercicioIdx, exercicioNome) {
    var treino   = todosTipos[tipoIndex].treinos[treinoIndex];
    var lastSets = getLastSetsForExercise(exercicioNome, treino.nome);
    if (!lastSets || lastSets.length === 0) {
        mostrarNotificacao('\ud83d\udccb Nenhum treino anterior encontrado', 'warning');
        return;
    }
    var _ids = obterIds(tipoIndex, treinoIndex);
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, lastSets);

    rerenderSetsContainer(tipoIndex, treinoIndex, exercicioIdx, lastSets);
    atualizarResumoExercicio(exercicioIdx, lastSets);
    atualizarEstadoConcluido(exercicioIdx, lastSets);
    mostrarNotificacao('\ud83d\udccb ' + lastSets.length + ' s\u00e9rie(s) copiada(s) do \u00faltimo treino');
}

function rerenderSetsContainer(tipoIndex, treinoIndex, exercicioIdx, sets) {
    var container = document.getElementById('setsContainer_' + exercicioIdx);
    if (!container) return;
    container.innerHTML = '';
    sets.forEach(function(set, si) {
        container.appendChild(createSetRow(tipoIndex, treinoIndex, exercicioIdx, si, set));
    });
}

// -------- ATUALIZA RESUMO VISUAL --------

function atualizarResumoExercicio(exercicioIdx, sets) {
    var el = document.getElementById('exSummary_' + exercicioIdx);
    if (!el) return;
    var s = calcExerciseSummary(sets);
    if (s.totalSets === 0) { el.innerHTML = ''; return; }
    var parts = [s.completedCount + '/' + s.totalSets + ' s\u00e9ries'];
    if (s.totalReps > 0) parts.push(s.totalReps + ' reps');
    if (s.volume > 0)    parts.push('<strong>' + s.volume.toLocaleString('pt-BR') + '\u00a0kg</strong> vol.');
    el.innerHTML = '<span class="ex-summary-text">' + parts.join(' &bull; ') + '</span>';
}

function atualizarEstadoConcluido(exercicioIdx, sets) {
    var item = document.getElementById('exItem_' + exercicioIdx);
    var btn  = document.getElementById('btnExConcluir_' + exercicioIdx);
    if (!item || !btn) return;
    var allDone = sets.length > 0 && sets.every(function(s) { return s.completed; });
    item.classList.toggle('concluido', allDone);
    btn.classList.toggle('concluido', allDone);
    btn.textContent = allDone ? '\u2713 Feito' : 'Concluir';
}

// =============================================
//  SUBSTITUIÇÃO DE EXERCÍCIOS
//  A troca vale só para o treino em andamento. Fica salva até finalizar,
//  junto com as séries do exercício original, que voltam no próximo treino.
// =============================================

var SUBST_KEY = 'marceloSubstSessao'; // { [treinoId]: { [exercicioIdx]: {...} } }

function _lerSubstituicoes() {
    try { return JSON.parse(localStorage.getItem(SUBST_KEY)) || {}; } catch(e) { return {}; }
}

function carregarSubstituicoes(treinoId) {
    return _lerSubstituicoes()[treinoId] || {};
}

function salvarSubstituicoes(treinoId, mapa) {
    var todas = _lerSubstituicoes();
    if (Object.keys(mapa).length > 0) todas[treinoId] = mapa;
    else delete todas[treinoId];
    localStorage.setItem(SUBST_KEY, JSON.stringify(todas));
}

/** Exercício que está sendo feito na posição i: o substituto, se houve troca. */
function exercicioDaSessao(original, i) {
    var sub = _sessionSubstitutions[i];
    return (sub && sub.substituto) || original;
}

/** Devolve as séries dos exercícios originais e esquece as trocas do treino. */
function desfazerSubstituicoes(tipoId, treinoId) {
    var mapa = carregarSubstituicoes(treinoId);
    Object.keys(mapa).forEach(function(i) {
        if (!mapa[i].permanent && mapa[i].seriesOriginais) {
            saveSets(tipoId, treinoId, i, mapa[i].seriesOriginais);
        }
    });
    salvarSubstituicoes(treinoId, {});
    _sessionSubstitutions = {};
}

var MOTIVOS_SUBSTITUICAO = [
    'Máquina ocupada',
    'Dor/desconforto',
    'Falta de equipamento',
    'Variação planejada',
    'Outro'
];

function abrirModalSubstituicao(exercicioIdx, exercicio, tipoIndex, treinoIndex) {
    var nomeAtual  = exNome(exercicio);
    var libId      = (typeof exercicio === 'object' && exercicio) ? exercicio._libId : null;
    var motivoSel  = MOTIVOS_SUBSTITUICAO[0];

    // Remove modal anterior se existir
    var oldModal = document.getElementById('modal-substituicao');
    if (oldModal) oldModal.remove();

    var modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modal-substituicao';
    modal.style.zIndex = '2100';
    modal.addEventListener('click', function(e) {
        if (e.target === modal) modal.remove();
    });

    var conteudo = document.createElement('div');
    conteudo.className = 'modal-content sub-modal-content';
    conteudo.id = 'sub-modal-inner';

    // Alternativas da biblioteca (se exercício vinculado)
    var altsHtml = '';
    if (libId && typeof _bibEncontrarPorId === 'function') {
        var libEx = _bibEncontrarPorId(libId);
        if (libEx && Array.isArray(libEx.alternatives) && libEx.alternatives.length > 0) {
            var altItems = libEx.alternatives.map(function(altId) {
                var altEx = _bibEncontrarPorId(altId);
                if (!altEx) return '';
                var cor = (typeof _bibGrupoCores !== 'undefined' && _bibGrupoCores[altEx.muscleGroup])
                    ? _bibGrupoCores[altEx.muscleGroup] : '#94A3B8';
                return '<div class="sub-alt-card" onclick="_selecionarSubstitutoLibraria(' + jsArg(altId) + ',' + exercicioIdx + ',' + tipoIndex + ',' + treinoIndex + ')">' +
                    '<span class="sub-alt-nome">' + esc(altEx.name) + '</span>' +
                    '<span class="bib-badge bib-badge-grupo" style="background:' + cor + '22;color:' + cor + ';border-color:' + cor + '55">' + esc(altEx.muscleGroup) + '</span>' +
                    '</div>';
            }).join('');
            if (altItems) {
                altsHtml = '<div class="sub-section">' +
                    '<h4 class="sub-section-title">Alternativas sugeridas</h4>' +
                    '<div class="sub-alts-lista">' + altItems + '</div>' +
                '</div>';
            }
        }
    }

    // Motivos
    var motivosHtml = MOTIVOS_SUBSTITUICAO.map(function(m) {
        return '<button class="sub-motivo-btn' + (m === motivoSel ? ' ativo' : '') + '" ' +
            'onclick="_subSelecionarMotivo(this)">' + esc(m) + '</button>';
    }).join('');

    conteudo.innerHTML =
        '<div class="modal-header">' +
            '<h2>🔄 Substituir Exercício</h2>' +
            '<p>Exercício atual: <strong>' + esc(nomeAtual) + '</strong></p>' +
        '</div>' +
        '<div class="sub-modal-body">' +
            altsHtml +
            '<div class="sub-section">' +
                '<h4 class="sub-section-title">Motivo da substituição</h4>' +
                '<div class="sub-motivos">' + motivosHtml + '</div>' +
            '</div>' +
            '<div class="sub-section">' +
                '<h4 class="sub-section-title">Escolher da biblioteca</h4>' +
                '<p style="opacity:.6;font-size:.85rem;margin:0 0 10px">Busque qualquer exercício na biblioteca</p>' +
                '<button class="btn-bib-treino" style="width:100%" onclick="_abrirBibliotecaSubstituicao(' + exercicioIdx + ',' + tipoIndex + ',' + treinoIndex + ')">📚 Abrir biblioteca</button>' +
            '</div>' +
            '<div class="sub-section sub-permanente-wrap">' +
                '<label class="sub-permanente-label">' +
                    '<input type="checkbox" id="sub-chk-permanente"> ' +
                    '<span>Usar sempre essa substituição para <strong>' + esc(nomeAtual) + '</strong></span>' +
                '</label>' +
            '</div>' +
        '</div>' +
        '<div class="modal-footer">' +
            '<button class="btn-cancelar" onclick="document.getElementById(\'modal-substituicao\').remove()">Cancelar</button>' +
        '</div>';

    modal.appendChild(conteudo);
    document.body.appendChild(modal);
}

function _subSelecionarMotivo(btn) {
    var container = btn.closest('.sub-motivos');
    if (!container) return;
    container.querySelectorAll('.sub-motivo-btn').forEach(function(b) { b.classList.remove('ativo'); });
    btn.classList.add('ativo');
}

function _subGetMotivo() {
    var ativo = document.querySelector('.sub-motivo-btn.ativo');
    return ativo ? ativo.textContent.trim() : MOTIVOS_SUBSTITUICAO[0];
}

function _abrirBibliotecaSubstituicao(exercicioIdx, tipoIndex, treinoIndex) {
    if (typeof verBiblioteca !== 'function') return;

    // Obter o exercício atual para alimentar o ranking
    var exercicioAtual = null;
    if (todosTipos && todosTipos[tipoIndex] && todosTipos[tipoIndex].treinos &&
        todosTipos[tipoIndex].treinos[treinoIndex]) {
        exercicioAtual = todosTipos[tipoIndex].treinos[treinoIndex].exercicios[exercicioIdx];
    }

    // Preferir dados completos da biblioteca (têm movementPattern, alternatives, etc.)
    var libExAtual = null;
    if (exercicioAtual && exercicioAtual._libId && typeof _bibEncontrarPorId === 'function') {
        libExAtual = _bibEncontrarPorId(exercicioAtual._libId);
    }
    // Fallback: buscar pelo nome na biblioteca
    if (!libExAtual && exercicioAtual && typeof carregarBiblioteca === 'function') {
        var nomeAtual = exNome(exercicioAtual).toLowerCase();
        var bibLib = carregarBiblioteca();
        for (var i = 0; i < bibLib.length; i++) {
            if (bibLib[i].name && bibLib[i].name.toLowerCase() === nomeAtual) {
                libExAtual = bibLib[i]; break;
            }
        }
    }

    verBiblioteca(false, {
        exercicioIdx: exercicioIdx,
        tipoIndex: tipoIndex,
        treinoIndex: treinoIndex,
        exercicioAtual: libExAtual || exercicioAtual,
        onSelect: function(novoEx) {
            _aplicarSubstituicao(exercicioIdx, tipoIndex, treinoIndex, novoEx);
        }
    });
}

function _selecionarSubstitutoLibraria(altId, exercicioIdx, tipoIndex, treinoIndex) {
    if (typeof _bibEncontrarPorId !== 'function') return;
    var novoEx = _bibEncontrarPorId(altId);
    if (!novoEx) { mostrarNotificacao('⚠️ Exercício não encontrado!', 'warning'); return; }
    _aplicarSubstituicao(parseInt(exercicioIdx), tipoIndex, treinoIndex, novoEx);
}

function _aplicarSubstituicao(exercicioIdx, tipoIndex, treinoIndex, novoEx) {
    var motivo    = _subGetMotivo();
    var permanente = document.getElementById('sub-chk-permanente');
    var isPerm    = permanente ? permanente.checked : false;

    var _ids      = obterIds(tipoIndex, treinoIndex);
    var treino    = todosTipos[tipoIndex].treinos[treinoIndex];
    var novoExObj = {
        nome: novoEx.name,
        _libId: novoEx.id,
        muscleGroup: novoEx.muscleGroup,
        defaultSets: novoEx.defaultSets,
        defaultReps: novoEx.defaultReps,
        defaultRestSeconds: novoEx.defaultRestSeconds,
        notes: novoEx.notes
    };

    // Trocar de novo na mesma sessão mantém o primeiro exercício como original
    var anterior = _sessionSubstitutions[exercicioIdx];
    if (anterior && anterior.permanent) anterior = null;
    var originalExercicio = anterior ? anterior.originalExercicio : treino.exercicios[exercicioIdx];

    // Registrar substituição na sessão
    _sessionSubstitutions[exercicioIdx] = {
        originalExercicio: originalExercicio,
        seriesOriginais: anterior ? anterior.seriesOriginais
            : loadSets(_ids.tipoId, _ids.treinoId, exercicioIdx).map(function(s) {
                return { weight: s.weight, reps: s.reps, completed: false };
            }),
        substituto: novoExObj,
        reason: motivo,
        permanent: isPerm
    };
    salvarSubstituicoes(_ids.treinoId, _sessionSubstitutions);

    // "Usar sempre": troca o exercício no próprio treino e guarda o original como alternativa
    if (isPerm) {
        treino.exercicios[exercicioIdx] = novoExObj;
        salvarTodosOsTreinos();
        if (originalExercicio && originalExercicio._libId) {
            _bibAddAlternativa(originalExercicio._libId, novoEx.id);
        }
    }

    // Fechar modal de substituição
    var mSub = document.getElementById('modal-substituicao');
    if (mSub) mSub.remove();

    // Substituir exercício no DOM da sessão
    // Resetar sets para o novo exercício (padrão da biblioteca)
    var newSets = [];
    var numSets = novoEx.defaultSets || 3;
    for (var i = 0; i < numSets; i++) newSets.push({ weight: 0, reps: 0, completed: false });
    saveSets(_ids.tipoId, _ids.treinoId, exercicioIdx, newSets);

    // Re-renderizar o card do exercício
    var oldItem = document.getElementById('exItem_' + exercicioIdx);
    if (oldItem && oldItem.parentNode) {
        var novoItem = renderExercicioComSeries(novoExObj, exercicioIdx, tipoIndex, treinoIndex);
        oldItem.parentNode.replaceChild(novoItem, oldItem);
    }

    var origNome = exNome(originalExercicio || '');
    mostrarNotificacao('🔄 ' + (origNome ? origNome + ' → ' : '') + novoEx.name +
        (isPerm ? ' (a partir de agora)' : ''));
}
