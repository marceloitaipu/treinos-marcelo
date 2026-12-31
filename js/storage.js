// =============================================
//  CONTROLE DO localStorage
//  Toda leitura/escrita de dados persistentes passa por aqui.
//  Chaves: marceloTreinos, marceloHistorico,
//          peso_<tipoId>_<treinoId>_N, series_..., concluido_...
//  Dependencias: utils.js, data.js
// =============================================

function garantirIds(lista) {
    if (!Array.isArray(lista)) return;
    lista.forEach(function(tipo) {
        if (!tipo) return;
        if (!tipo.id) tipo.id = gerarId();
        if (Array.isArray(tipo.treinos)) {
            tipo.treinos.forEach(function(t) {
                if (t && !t.id) t.id = gerarId();
            });
        }
    });
}

function obterIds(tipoIndex, treinoIndex) {
    const tipo   = todosTipos[tipoIndex];
    const treino = tipo && tipo.treinos ? tipo.treinos[treinoIndex] : null;
    return {
        tipoId:   tipo   ? tipo.id   : String(tipoIndex),
        treinoId: treino ? treino.id : String(treinoIndex)
    };
}

// Chaves de treino e progresso de todas as versões do app
const CHAVES_TREINO = /^(marceloTreinos|marceloTreinosV2|treinos|historicoTreinos|marceloHistorico|marceloHistoricoV2|tempoDescanso)$|^(peso_|series_|reps_|concluido_|serie_concluida_|sets_)/;
const CHAVE_COPIA   = 'marceloCopiaAntesV4';

/** Guarda, uma única vez, os dados como estavam antes de qualquer conversão. */
function guardarCopiaOriginal() {
    if (localStorage.getItem(CHAVE_COPIA)) return;
    const copia = {};
    Object.keys(localStorage).forEach(function(k) {
        if (CHAVES_TREINO.test(k)) copia[k] = localStorage.getItem(k);
    });
    if (Object.keys(copia).length > 0) localStorage.setItem(CHAVE_COPIA, JSON.stringify(copia));
}

/**
 * Converte os dados da v3.x para o controle por série (sets_):
 *  - séries/reps/peso gravados no próprio exercício (t._metas)
 *  - peso_T_t_E_serieN e reps_T_t_E_serieN (por índice)
 * Rodar depois de garantirIds() e antes de migrarChavesLegadas().
 */
function importarSeriesV3(lista) {
    const numero = function(v) { return Math.max(0, parseFloat(String(v || '').replace(',', '.')) || 0); };

    lista.forEach(function(tipo, ti) {
        tipo.treinos.forEach(function(treino, tni) {
            const metas = treino._metas || [];
            delete treino._metas;
            (treino.exercicios || []).forEach(function(_, ei) {
                const idx   = ti + '_' + tni + '_' + ei;
                const meta  = metas[ei] || {};
                const temPorSerie = Object.keys(localStorage).some(function(k) {
                    return k.startsWith('peso_' + idx + '_serie') || k.startsWith('reps_' + idx + '_serie');
                });
                if (!temPorSerie && !numero(meta.series) && !numero(meta.reps) && !numero(meta.peso)) return;
                if (localStorage.getItem(setsKey(tipo.id, treino.id, ei))) return;

                const total = Math.min(20, Math.max(1, Math.floor(
                    numero(localStorage.getItem('series_' + idx)) || numero(meta.series) || 3
                )));
                const pesoBase = localStorage.getItem('peso_' + idx) || meta.peso;
                const repsBase = localStorage.getItem('reps_' + idx) || meta.reps;
                const sets = [];
                for (let s = 1; s <= total; s++) {
                    sets.push({
                        weight:    numero(localStorage.getItem('peso_' + idx + '_serie' + s) || pesoBase),
                        reps:      Math.floor(numero(localStorage.getItem('reps_' + idx + '_serie' + s) || repsBase)),
                        completed: false
                    });
                }
                saveSets(tipo.id, treino.id, ei, sets);
            });
        });
    });

    // Já convertidas (e guardadas na cópia original): não reaplicar depois de "Zerar"
    Object.keys(localStorage).forEach(function(k) {
        if (/^(peso|reps)_\d+_\d+_\d+_serie\d+$/.test(k) || /^reps_\d+_\d+_\d+$/.test(k) ||
            /^serie_concluida_\d+_\d+_\d+_\d+$/.test(k)) localStorage.removeItem(k);
    });
}

function migrarChavesLegadas() {
    // Sempre executa: a versão antiga do app ainda pode ter gravado chaves por índice
    const prefixos = ['peso_', 'series_', 'concluido_'];
    const keysParaMigrar = [];
    Object.keys(localStorage).forEach(function(k) {
        prefixos.forEach(function(pfx) {
            if (k.startsWith(pfx)) {
                const partes = k.slice(pfx.length).split('_');
                if (partes.length === 3 && partes.every(function(p){ return /^\d+$/.test(p); })) {
                    keysParaMigrar.push({ key: k, pfx: pfx, partes: partes });
                }
            }
        });
    });
    keysParaMigrar.forEach(function(entry) {
        const tipoIdx   = parseInt(entry.partes[0]);
        const treinoIdx = parseInt(entry.partes[1]);
        const exIdx     = entry.partes[2];
        const tipo   = todosTipos[tipoIdx];
        const treino = tipo && tipo.treinos ? tipo.treinos[treinoIdx] : null;
        if (!tipo || !treino) return;
        const novaKey = entry.pfx + tipo.id + '_' + treino.id + '_' + exIdx;
        if (!localStorage.getItem(novaKey)) {
            localStorage.setItem(novaKey, localStorage.getItem(entry.key));
        }
        localStorage.removeItem(entry.key);
    });
    localStorage.setItem('marceloChavesMigradas', 'v2');
    console.log('✅ Migração de chaves concluída');
}

function carregarTreinosSalvos() {
    // Suporta chave nova ('marceloTreinos') e legada ('marceloTreinosV2', 'treinos')
    const raw = localStorage.getItem('marceloTreinos')
             || localStorage.getItem('marceloTreinosV2')
             || localStorage.getItem('treinos');
    if (!raw) return;
    try {
        const dados = JSON.parse(raw);
        const lista = Array.isArray(dados) ? dados : (dados.treinos || dados.tipos || []);
        if (!Array.isArray(lista) || lista.length === 0) return;
        const normalizada = normalizarExercicios(lista).filter(t => t && Array.isArray(t.treinos));
        if (normalizada.length === 0) return;
        // Substitui a lista inteira: mesclar por índice faria tipos deletados voltarem
        todosTipos.splice(0, todosTipos.length, ...normalizada);
        // Migra histórico legado (chave 'historicoTreinos' → 'marceloHistorico')
        const histLegado = localStorage.getItem('historicoTreinos');
        if (histLegado && !localStorage.getItem('marceloHistorico')) {
            localStorage.setItem('marceloHistorico', histLegado);
        }
        console.log('✅ Treinos carregados (' + normalizada.length + ' tipos)');
    } catch (e) {
        console.warn('⚠️ Erro ao carregar treinos salvos, usando padrões');
    }
}

function salvarTodosOsTreinos() {
    localStorage.setItem('marceloTreinos', JSON.stringify(todosTipos));
    nuvemAgendar();
}
