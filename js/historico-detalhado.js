// =============================================
//  HISTÓRICO DETALHADO V2 — CAMADA DE DADOS
//  Formato rico por sessão de treino.
//  localStorage key: marceloHistoricoV2 (array JSON, max 500)
//  Dependências: utils.js, storage.js, series.js
// =============================================

var HIST_V2_KEY = 'marceloHistoricoV2';
var HIST_V2_MAX = 500;

// ---- ID ----

function gerarHistId() {
    var d   = new Date();
    var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
    return 'hist_' + d.getFullYear() + '_' + pad(d.getMonth() + 1) + '_' + pad(d.getDate()) + '_' + Date.now().toString(36);
}

// ---- BUILD ----

/**
 * Constrói registro V2 completo para um treino finalizado.
 * @param {number} tipoIndex
 * @param {number} treinoIndex
 * @param {Date|null} startedAt  — quando o treino foi iniciado
 * @returns {object}
 */
function construirRegistroV2(tipoIndex, treinoIndex, startedAt) {
    var tipo   = todosTipos[tipoIndex];
    var treino = tipo.treinos[treinoIndex];
    var _ids   = obterIds(tipoIndex, treinoIndex);

    var finAt  = new Date();
    var stAt   = (startedAt instanceof Date && !isNaN(startedAt)) ? startedAt : finAt;
    var durMin = Math.max(0, Math.round((finAt - stAt) / 60000));

    var totalVolume   = 0;
    var totalSets     = 0;
    var totalCompSets = 0;
    var totalReps     = 0;

    var recordes  = calcularRecordes(); // antes deste treino
    var exercises = treino.exercicios.map(function(ex, i) {
        var nome    = exercicioDaSessao(ex, i); // o substituto, se houve troca
        var rawSets = loadSets(_ids.tipoId, _ids.treinoId, i);
        var exVol  = 0;
        var exReps = 0;
        var exComp = 0;

        var setsOut = rawSets.map(function(s, si) {
            var w = parseFloat(s.weight) || 0;
            var r = parseInt(s.reps)     || 0;
            var v = s.completed ? (w * r) : 0;
            if (s.completed) { exVol += v; exReps += r; exComp++; }
            return { setNumber: si + 1, weight: w, reps: r, completed: !!s.completed, volume: v };
        });

        totalVolume   += exVol;
        totalSets     += rawSets.length;
        totalCompSets += exComp;
        totalReps     += exReps;

        // Construir entrada base
        var exEntry = {
            name:          exNome(nome),
            totalVolume:   exVol,
            completedSets: exComp,
            totalReps:     exReps,
            sets:          setsOut
        };

        var maior   = setsOut.reduce(function(m, s) { return s.completed ? Math.max(m, s.weight) : m; }, 0);
        var recorde = recordes[exEntry.name];
        if (recorde && maior > recorde.peso) exEntry.record = { weight: maior, previous: recorde.peso };

        // Verificar se houve substituição nesta sessão para este índice
        if (typeof _sessionSubstitutions !== 'undefined' && _sessionSubstitutions[i]) {
            var sub = _sessionSubstitutions[i];
            exEntry.substitution = {
                originalName: exNome(sub.originalExercicio),
                reason:       sub.reason
            };
        }

        return exEntry;
    });

    return {
        id:              gerarHistId(),
        version:         2,
        date:            dataLocalISO(stAt),
        startedAt:       stAt.toISOString(),
        finishedAt:      finAt.toISOString(),
        durationMinutes: durMin,
        tipoId:          _ids.tipoId,
        treinoId:        _ids.treinoId,
        workoutTypeName: tipo  ? tipo.nome   : '',
        workoutName:     treino ? treino.nome : '',
        totalVolume:     totalVolume,
        totalSets:       totalSets,
        completedSets:   totalCompSets,
        totalReps:       totalReps,
        exercises:       exercises
    };
}

// ---- STORAGE V2 ----

function salvarHistoricoV2(registro) {
    var hist = carregarHistoricoV2();
    hist.unshift(registro);
    if (hist.length > HIST_V2_MAX) hist.length = HIST_V2_MAX;
    localStorage.setItem(HIST_V2_KEY, JSON.stringify(hist));
}

function _lerListaHistorico(chave) {
    try {
        var lista = JSON.parse(localStorage.getItem(chave) || '[]');
        return Array.isArray(lista) ? lista.filter(Boolean) : [];
    } catch(e) { return []; }
}

function carregarHistoricoV2() {
    return _lerListaHistorico(HIST_V2_KEY).map(function(h) {
        // Registros antigos gravaram a data em UTC; o horário de início é a fonte correta
        var inicio = new Date(h.startedAt);
        if (h.startedAt && !isNaN(inicio)) h.date = dataLocalISO(inicio);
        return h;
    });
}

function carregarHistoricoV1() {
    return _lerListaHistorico('marceloHistorico');
}

function excluirRegistroV2(id) {
    var hist     = carregarHistoricoV2();
    var excluido = hist.filter(function(h) { return h.id === id; })[0];
    localStorage.setItem(HIST_V2_KEY, JSON.stringify(hist.filter(function(h) { return h.id !== id; })));

    // Remove também a cópia legada, senão ela reaparece na lista
    if (excluido) {
        localStorage.setItem('marceloHistorico', JSON.stringify(
            carregarHistoricoV1().filter(function(h) { return !_v1EhCopiaDe(h, excluido); })
        ));
    }
}

function excluirRegistroV1(v1Key) {
    localStorage.setItem('marceloHistorico', JSON.stringify(
        carregarHistoricoV1().filter(function(h) { return _v1Normalizar(h)._v1Key !== v1Key; })
    ));
}

// ---- MERGE V1 + V2 ----

/** Aceita "dd/mm/yyyy, HH:MM:SS" (v4) e ISO (v3.x). Retorna Date ou null. */
function _v1ParseData(texto) {
    var m = String(texto || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    var d = m
        ? new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0))
        : new Date(texto || NaN);
    return isNaN(d) ? null : d;
}

/** Converte entradas V1 (v4 e v3.x) para um formato único. */
function _v1Normalizar(h) {
    var nome  = h.nome || h.treinoNome || '';
    var tipo  = h.tipo || h.tipoNome   || '';
    var data  = _v1ParseData(h.data);
    return {
        version:         1,
        _v1Key:          (h.data || '') + '__' + nome,
        id:              'v1__' + (h.data || '') + '__' + nome,
        date:            data ? dataLocalISO(data) : '',
        dataBR:          data ? data.toLocaleString('pt-BR') : (h.data || ''),
        workoutTypeName: tipo,
        workoutName:     nome,
        exercicios:      (Array.isArray(h.exercicios) ? h.exercicios : []).map(function(ex) {
            return ex && typeof ex === 'object' ? (ex.nome || '') : ex;
        })
    };
}

/** true se a entrada V1 é a cópia legada gravada junto com o registro V2. */
function _v1EhCopiaDe(v1, v2) {
    if (v1.v2Id) return v1.v2Id === v2.id;
    // Entradas sem v2Id: gravadas no mesmo instante em que o V2 foi finalizado
    var data = _v1ParseData(v1.data);
    return !!data && v1.nome === v2.workoutName &&
           Math.abs(data - new Date(v2.finishedAt)) <= 2000;
}

/**
 * Retorna lista combinada: V2 primeiro, depois entradas V1 sem duplicata.
 * Cada entrada V1 recebe { version:1, _v1Key, date (ISO), ... }.
 */
function carregarHistoricoCompleto() {
    var v2 = carregarHistoricoV2();
    var v1 = carregarHistoricoV1().filter(function(h) {
        return !v2.some(function(r) { return _v1EhCopiaDe(h, r); });
    });
    return v2.concat(v1.map(_v1Normalizar));
}

// ---- FORMAT HELPERS ----

function histFormatDuration(min) {
    if (!min || min < 1) return null;
    if (min < 60) return min + 'min';
    var h = Math.floor(min / 60);
    var m = min % 60;
    return h + 'h' + (m > 0 ? (m < 10 ? '0' : '') + m + 'min' : '');
}

function histFormatVolume(vol) {
    if (!vol || vol < 1) return '\u2014';
    if (vol >= 1000) return (vol / 1000).toFixed(1).replace('.', ',') + 't';
    return vol.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '\u00a0kg';
}

function histFormatDateBR(isoDate) {
    if (!isoDate) return '';
    var p = isoDate.split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : isoDate;
}

function histFormatTime(isoStr) {
    if (!isoStr) return '';
    try {
        return new Date(isoStr).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch(e) { return ''; }
}
