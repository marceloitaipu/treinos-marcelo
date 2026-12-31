// =============================================
//  PROGRESSÃO DE CARGA
//  Analisa o histórico de cada exercício e sugere
//  se o usuário deve aumentar, manter ou reduzir carga.
//
//  Storage keys:
//    marceloProgressaoSugestoes  → { [exName]: SugestaoObj }
//    marceloProgressaoPrefill    → { [exName]: number }
//
//  Dependências: utils.js, historico-detalhado.js, historico.js, biblioteca.js
// =============================================

var PROG_KEY         = 'marceloProgressaoSugestoes';
var PROG_PREFILL_KEY = 'marceloProgressaoPrefill';

// =============================================
//  STORAGE
// =============================================

function carregarSugestoes() {
    try { return JSON.parse(localStorage.getItem(PROG_KEY) || '{}'); }
    catch(e) { return {}; }
}

function salvarSugestoes(obj) {
    localStorage.setItem(PROG_KEY, JSON.stringify(obj));
}

function carregarPrefill() {
    try { return JSON.parse(localStorage.getItem(PROG_PREFILL_KEY) || '{}'); }
    catch(e) { return {}; }
}

function salvarPrefill(obj) {
    localStorage.setItem(PROG_PREFILL_KEY, JSON.stringify(obj));
}

// =============================================
//  UTILITÁRIOS DE ANÁLISE
// =============================================

/**
 * Converte string de reps para objeto de faixa.
 * '8-12' → { min: 8, max: 12 }
 * '10'   → { min: 10, max: 10 }
 * '20-40min' → null (cardio/tempo — ignorado)
 */
function _parseFaixaReps(repsStr) {
    if (!repsStr || typeof repsStr !== 'string') return null;
    // Ignorar reps baseadas em tempo (cardio)
    if (repsStr.indexOf('min') >= 0 || /\d+s$/.test(repsStr.trim())) return null;
    // Faixa ex: '8-12' ou '8–12'
    var m = repsStr.match(/^(\d+)\s*[-\u2013]\s*(\d+)/);
    if (m) {
        var a = parseInt(m[1]), b = parseInt(m[2]);
        if (!isNaN(a) && !isNaN(b)) return { min: Math.min(a, b), max: Math.max(a, b) };
    }
    // Número único
    var n = parseInt(repsStr);
    if (!isNaN(n) && n > 0) return { min: n, max: n };
    return null;
}

/**
 * Calcula o peso sugerido para o próximo treino.
 * Aumentos conservadores por tipo de equipamento.
 * Retorna null se não aplicável (peso corporal, etc.).
 */
function _calcAumentoKg(equipment, currentWeight) {
    if (!currentWeight || currentWeight <= 0) return null;
    var eq = (equipment || '').toLowerCase().trim();

    var novoKg;
    if (eq === 'halteres') {
        // +2 kg (conservador: 10→12, 12→14...)
        novoKg = currentWeight + 2;
    } else if (eq === 'barra' || eq === 'kettlebell') {
        // Mínimo +2.5 kg (passo de barra)
        novoKg = currentWeight + 2.5;
    } else if (eq === 'máquina' || eq === 'maquina') {
        // +5%, mínimo 2.5 kg, arredondado para múltiplo de 2.5
        novoKg = currentWeight + Math.max(2.5, currentWeight * 0.05);
    } else if (eq === 'cabo') {
        novoKg = currentWeight + 2.5;
    } else if (eq === 'peso corporal' || eq === 'elástico' || eq === 'elastico' || eq === 'esteira') {
        return null; // Sem sugestão de peso para estes
    } else {
        novoKg = currentWeight + 2.5; // Padrão conservador
    }

    // Arredondar para múltiplo de 0.5 (evitar decimais estranhos)
    return Math.round(novoKg * 2) / 2;
}

/**
 * Busca equipamento e reps padrão de um exercício na biblioteca pelo nome.
 */
function _progBuscarInfoEx(exName) {
    if (typeof carregarBiblioteca !== 'function') return { equipment: '', defaultReps: '' };
    var lib = carregarBiblioteca();
    for (var i = 0; i < lib.length; i++) {
        if (lib[i].name === exName) {
            return { equipment: lib[i].equipment || '', defaultReps: lib[i].defaultReps || '' };
        }
    }
    return { equipment: '', defaultReps: '' };
}

// =============================================
//  BUSCA NO HISTÓRICO
// =============================================

/**
 * Retorna os registros do exercício pelo nome (V2), mais recente primeiro.
 * Cada item: { date, workoutName, sets, completedSets, totalReps, substitution }
 */
function _getHistoricoEx(exName) {
    var hist  = (typeof carregarHistoricoV2 === 'function') ? carregarHistoricoV2() : [];
    var found = [];
    // hist já vem mais recente primeiro
    hist.forEach(function(h) {
        if (h.version !== 2 || !Array.isArray(h.exercises)) return;
        h.exercises.forEach(function(ex) {
            if (ex.name === exName) {
                found.push({
                    date:          h.date,
                    workoutName:   h.workoutName,
                    treinoId:      h.treinoId,
                    sets:          ex.sets || [],
                    completedSets: ex.completedSets || 0,
                    totalReps:     ex.totalReps || 0,
                    substitution:  ex.substitution || null
                });
            }
        });
    });
    return found; // mais recente primeiro
}

// =============================================
//  ANÁLISE PRINCIPAL
// =============================================

/**
 * Analisa o histórico do exercício e retorna uma SugestaoObj.
 * Se equipment/defaultReps não fornecidos, busca na biblioteca pelo nome.
 *
 * SugestaoObj: {
 *   exName, action, currentWeight, suggestedWeight,
 *   message, date, applied, ignored
 * }
 */
function analisarProgressao(exName, equipment, defaultReps) {
    // Completar info ausente com dados da biblioteca
    if (!equipment || !defaultReps) {
        var info = _progBuscarInfoEx(exName);
        if (!equipment)   equipment   = info.equipment;
        if (!defaultReps) defaultReps = info.defaultReps;
    }

    var historico = _getHistoricoEx(exName);
    var hoje      = dataLocalISO();

    var base = {
        exName:          exName,
        action:          'sem_dados',
        currentWeight:   0,
        suggestedWeight: null,
        message:         'Ainda não há histórico suficiente para sugerir progressão.',
        date:            hoje,
        applied:         false,
        ignored:         false
    };

    if (historico.length === 0) return base;

    var ultima   = historico[0]; // sessão mais recente
    var compSets = (ultima.sets || []).filter(function(s) { return s.completed; });
    if (compSets.length === 0) return base;

    // A meta definida no treino vale mais que o padrão da biblioteca
    var meta = metaExercicio(ultima.treinoId, exName);
    if (meta) defaultReps = meta.reps;

    // Carga atual: maior peso nas séries concluídas
    var currentWeight = compSets.reduce(function(max, s) {
        return Math.max(max, parseFloat(s.weight) || 0);
    }, 0);

    // ── Verificar dor/desconforto recente ────────────────────────
    // Busca nas últimas 2 sessões do exercício se houve substituição por dor
    var temDor = historico.slice(0, 2).some(function(h) {
        return h.substitution &&
               h.substitution.reason &&
               h.substitution.reason.toLowerCase().indexOf('dor') >= 0;
    });

    if (temDor) {
        return Object.assign({}, base, {
            action:        'descansar',
            currentWeight: currentWeight,
            message: '⚠️ Foram registrados episódios de desconforto recentemente. ' +
                     'Avalie como está se sentindo antes de alterar a carga.'
        });
    }

    // ── Verificar queda significativa de reps ─────────────────────
    var quedaGrande = false;
    if (historico.length >= 2) {
        var anterior = historico[1];
        var compAnt  = (anterior.sets || []).filter(function(s) { return s.completed; });
        var repsUlt  = compSets.reduce(function(s, x) { return s + (parseInt(x.reps) || 0); }, 0);
        var repsAnt  = compAnt.reduce(function(s, x)  { return s + (parseInt(x.reps) || 0); }, 0);
        // Queda >25% no total de reps
        if (repsAnt > 0 && repsUlt < repsAnt * 0.75) quedaGrande = true;
    }

    var faixa = _parseFaixaReps(defaultReps);
    var faixaTxt = !faixa ? '' : faixa.min === faixa.max ? String(faixa.min) : faixa.min + '–' + faixa.max;

    if (faixa) {
        // ── Análise COM faixa de reps ──────────────────────────────
        var repsVals      = compSets.map(function(s) { return parseInt(s.reps) || 0; });
        var todasAcimaMax = repsVals.length > 0 && (!meta || repsVals.length >= meta.series) && repsVals.every(function(r) { return r >= faixa.max; });
        var algumaAbaixo  = repsVals.some(function(r) { return r < faixa.min; });

        if (todasAcimaMax && !quedaGrande && (meta || historico.length >= 2)) {
            // Todas as séries no topo — candidato a aumento
            var novoKg = _calcAumentoKg(equipment, currentWeight);
            if (novoKg && novoKg > currentWeight) {
                return Object.assign({}, base, {
                    action:          'aumentar',
                    currentWeight:   currentWeight,
                    suggestedWeight: novoKg,
                    message: '✅ Você completou ' + compSets.length + ' série(s) no topo da faixa (' +
                        faixa.max + '+ reps). Próximo treino: tente aumentar de ' +
                        currentWeight + ' kg para ' + novoKg + ' kg.'
                });
            }
            return Object.assign({}, base, {
                action:        'mais_reps',
                currentWeight: currentWeight,
                message: '✅ Você completou todas as séries no topo da faixa (' + faixa.max + '+ reps). ' +
                    'Continue aumentando as reps ou tente uma carga levemente maior.'
            });
        }

        if (algumaAbaixo) {
            if (quedaGrande) {
                return Object.assign({}, base, {
                    action:        'reduzir',
                    currentWeight: currentWeight,
                    message: '⚠️ Suas séries ficaram abaixo da faixa mínima (' + faixa.min + ' reps) e ' +
                        'o desempenho caiu em relação ao treino anterior. Considere reduzir um pouco ' +
                        'a carga para manter a qualidade de execução.'
                });
            }
            return Object.assign({}, base, {
                action:        'manter',
                currentWeight: currentWeight,
                message: '➡️ Algumas séries ficaram abaixo da faixa ideal (' + faixaTxt + ' reps). ' +
                    'Mantenha ' + (currentWeight > 0 ? currentWeight + ' kg' : 'a mesma carga') +
                    ' e tente completar todas as séries dentro da faixa.'
            });
        }

        // Reps na meta, mas faltaram séries
        if (meta && repsVals.length < meta.series) {
            return Object.assign({}, base, {
                action:        'manter',
                currentWeight: currentWeight,
                message: '➡️ Você fez ' + repsVals.length + ' de ' + meta.series + ' séries da meta. ' +
                    'Complete todas antes de subir a carga.'
            });
        }

        // Dentro da faixa ideal
        return Object.assign({}, base, {
            action:        'manter',
            currentWeight: currentWeight,
            message: '➡️ Você está na faixa ideal (' + faixaTxt + ' reps). ' +
                'Mantenha ' + (currentWeight > 0 ? currentWeight + ' kg' : 'a mesma carga') +
                ' no próximo treino.'
        });

    } else {
        // ── Análise SEM faixa: comparar volume com sessão anterior ─
        if (historico.length < 2) {
            return Object.assign({}, base, {
                currentWeight: currentWeight,
                message: 'Continue treinando para obter sugestões (mínimo 2 sessões registradas por exercício).'
            });
        }

        var anterior2 = historico[1];
        var compAnt2  = (anterior2.sets || []).filter(function(s) { return s.completed; });
        var volUlt    = compSets.reduce(function(a, s) { return a + (s.volume || 0); }, 0);
        var volAnt2   = compAnt2.reduce(function(a, s) { return a + (s.volume || 0); }, 0);

        if (quedaGrande) {
            return Object.assign({}, base, {
                action:        'manter',
                currentWeight: currentWeight,
                message: '➡️ Houve queda no desempenho em relação ao último treino. Mantenha ' +
                    (currentWeight > 0 ? currentWeight + ' kg' : 'a mesma carga') + ' até estabilizar.'
            });
        }

        // Volume melhorou ≥5%
        if (volAnt2 > 0 && volUlt >= volAnt2 * 1.05) {
            var novoKg2 = _calcAumentoKg(equipment, currentWeight);
            if (novoKg2 && novoKg2 > currentWeight) {
                return Object.assign({}, base, {
                    action:          'aumentar',
                    currentWeight:   currentWeight,
                    suggestedWeight: novoKg2,
                    message: '✅ Seu volume melhorou em relação ao treino anterior. ' +
                        'Próximo treino: tente aumentar de ' + currentWeight + ' kg para ' + novoKg2 + ' kg.'
                });
            }
            return Object.assign({}, base, {
                action:        'mais_reps',
                currentWeight: currentWeight,
                message: '✅ Seu desempenho melhorou! Tente aumentar as reps ou considere uma carga levemente maior.'
            });
        }

        return Object.assign({}, base, {
            action:        'manter',
            currentWeight: currentWeight,
            message: '➡️ Desempenho estável. Mantenha ' +
                (currentWeight > 0 ? currentWeight + ' kg' : 'a mesma carga') + ' no próximo treino.'
        });
    }
}

// =============================================
//  GERAÇÃO EM LOTE (para um treino completo)
// =============================================

/**
 * Analisa todos os exercícios de um treino e persiste as sugestões.
 * Retorna array de SugestaoObj (sem 'sem_dados').
 */
function gerarSugestoesTreino(tipoIndex, treinoIndex) {
    var tipo   = todosTipos[tipoIndex];
    var treino = tipo ? tipo.treinos[treinoIndex] : null;
    if (!treino) return [];

    var sugestoes  = carregarSugestoes();
    var resultados = [];

    treino.exercicios.forEach(function(ex) {
        var nome      = exNome(ex);
        var equipment = '';
        var defReps   = '';

        if (typeof ex === 'object' && ex && ex._libId) {
            var libEx = typeof _bibEncontrarPorId === 'function'
                ? _bibEncontrarPorId(ex._libId) : null;
            if (libEx) {
                equipment = libEx.equipment   || '';
                defReps   = libEx.defaultReps || '';
            } else {
                equipment = ex.equipment   || '';
                defReps   = ex.defaultReps || '';
            }
        }

        var sug    = analisarProgressao(nome, equipment, defReps);
        var antigo = sugestoes[nome];
        // Preservar 'applied' se a sugestão não mudou (evitar resetar preferência)
        if (antigo && antigo.action === sug.action &&
            antigo.suggestedWeight === sug.suggestedWeight && antigo.applied && !antigo.ignored) {
            sug.applied = true;
        }
        sugestoes[nome] = sug;
        resultados.push(sug);
    });

    salvarSugestoes(sugestoes);
    return resultados;
}

// =============================================
//  AÇÕES DO USUÁRIO
// =============================================

function aplicarSugestaoProgressao(exName) {
    var sugestoes = carregarSugestoes();
    var sug       = sugestoes[exName];
    if (!sug) return;

    sug.applied = true;
    sug.ignored = false;
    sugestoes[exName] = sug;
    salvarSugestoes(sugestoes);

    if (sug.suggestedWeight && sug.suggestedWeight > 0) {
        var prefill = carregarPrefill();
        prefill[exName] = sug.suggestedWeight;
        salvarPrefill(prefill);
        mostrarNotificacao('✅ Carga ' + sug.suggestedWeight + ' kg salva para o próximo treino!');
    } else {
        mostrarNotificacao('✅ Sugestão aplicada!');
    }

    _progAtualizarCards(exName);
}

function ignorarSugestaoProgressao(exName) {
    var sugestoes = carregarSugestoes();
    if (!sugestoes[exName]) return;
    sugestoes[exName].ignored = true;
    sugestoes[exName].applied = false;
    salvarSugestoes(sugestoes);
    _progAtualizarCards(exName);
}

function _progAtualizarCards(exName) {
    var sugestoes = carregarSugestoes();
    var sug       = sugestoes[exName];
    if (!sug) return;
    // Atualiza botões de todos os cards visíveis para este exercício
    document.querySelectorAll('.prog-card, .prog-inline').forEach(function(el) {
        if (el.getAttribute('data-ex-name') === exName) {
            var actions = el.querySelector('.prog-card-actions, .prog-inline-actions');
            if (actions) actions.innerHTML = _progBotoesHTML(sug);
        }
    });
}

// =============================================
//  HTML HELPERS
// =============================================

var _PROG_CFG = {
    aumentar:  { cls: 'prog--aumentar',  icon: '📈', label: 'Aumentar carga'  },
    manter:    { cls: 'prog--manter',    icon: '➡️', label: 'Manter carga'    },
    mais_reps: { cls: 'prog--mais-reps', icon: '🔼', label: 'Mais repetições' },
    reduzir:   { cls: 'prog--reduzir',   icon: '📉', label: 'Reduzir carga'   },
    descansar: { cls: 'prog--descansar', icon: '⚠️', label: 'Atenção'         },
    sem_dados: { cls: 'prog--sem-dados', icon: '⏳', label: 'Sem dados'       }
};

function _progBotoesHTML(sug) {
    if (sug.action === 'sem_dados') return '';

    if (sug.applied) {
        return '<span class="prog-status prog-aplicado">✅ Carga salva para o próximo treino</span>';
    }
    if (sug.ignored) {
        // Permite desfazer
        return '<button class="btn-prog-desfazer" onclick="aplicarSugestaoProgressao(' +
            jsArg(sug.exName) + ')">Desfazer</button>';
    }

    var html = '';
    if (sug.action === 'aumentar' && sug.suggestedWeight) {
        html += '<button class="btn-prog-aplicar" onclick="aplicarSugestaoProgressao(' +
            jsArg(sug.exName) + ')">Aplicar ' + sug.suggestedWeight + '\u00A0kg</button>';
    }
    html += '<button class="btn-prog-ignorar" onclick="ignorarSugestaoProgressao(' +
        jsArg(sug.exName) + ')">Ignorar</button>';
    return html;
}

function _progCardHTML(sug) {
    var cfg = _PROG_CFG[sug.action] || _PROG_CFG.sem_dados;
    return '<div class="prog-card ' + cfg.cls + '" data-ex-name="' + esc(sug.exName) + '">' +
        '<div class="prog-card-header">' +
            '<span class="prog-card-icon">' + cfg.icon + '</span>' +
            '<span class="prog-card-nome">' + esc(sug.exName) + '</span>' +
            '<span class="prog-action-badge ' + cfg.cls + '">' + cfg.label + '</span>' +
        '</div>' +
        '<p class="prog-card-msg">' + esc(sug.message) + '</p>' +
        '<div class="prog-card-actions">' + _progBotoesHTML(sug) + '</div>' +
    '</div>';
}

// =============================================
//  INLINE NA SESSÃO (chamado de series.js)
// =============================================

/**
 * Cria elemento DOM com sugestão inline para o exercício.
 * Retorna null se não houver sugestão relevante.
 */
function progInlineEl(exName) {
    var sugestoes = carregarSugestoes();
    var sug       = sugestoes[exName];
    if (!sug || sug.action === 'sem_dados') return null;

    var cfg = _PROG_CFG[sug.action] || _PROG_CFG.sem_dados;
    var div = document.createElement('div');
    div.className = 'prog-inline ' + cfg.cls;
    div.setAttribute('data-ex-name', exName);

    // Mensagem resumida para display inline
    var msg = sug.message;
    if (msg.length > 120) msg = msg.slice(0, 117) + '\u2026';

    div.innerHTML =
        '<div class="prog-inline-body">' +
            '<span class="prog-inline-icon">' + cfg.icon + '</span>' +
            '<span class="prog-inline-msg">' + esc(msg) + '</span>' +
        '</div>' +
        '<div class="prog-inline-actions">' + _progBotoesHTML(sug) + '</div>';

    return div;
}

// =============================================
//  PREFILL DE PESO
// =============================================

/**
 * Retorna o peso pré-preenchido para o exercício (sugestão aceita).
 * Retorna null se não houver prefill.
 */
function progGetPrefill(exName) {
    var prefill = carregarPrefill();
    var w = prefill[exName];
    return (w && w > 0) ? w : null;
}

/**
 * Remove o prefill de um exercício após ser consumido na sessão.
 */
function progClearPrefill(exName) {
    var prefill = carregarPrefill();
    if (Object.prototype.hasOwnProperty.call(prefill, exName)) {
        delete prefill[exName];
        salvarPrefill(prefill);
    }
}

// =============================================
//  MODAL PÓS-TREINO
// =============================================

function progMostrarPosTreino(tipoIndex, treinoIndex) {
    var sugestoes  = gerarSugestoesTreino(tipoIndex, treinoIndex);
    var relevantes = sugestoes.filter(function(s) { return s.action !== 'sem_dados'; });
    if (relevantes.length === 0) return;

    var old = document.getElementById('modal-prog-pos');
    if (old) old.remove();

    var modal = document.createElement('div');
    modal.className    = 'modal-overlay';
    modal.id           = 'modal-prog-pos';
    modal.style.zIndex = '2200';
    modal.addEventListener('click', function(e) { if (e.target === modal) modal.remove(); });

    var conteudo = document.createElement('div');
    conteudo.className = 'modal-content prog-pos-content';
    conteudo.innerHTML =
        '<div class="modal-header">' +
            '<h2>📊 Sugestões de Progressão</h2>' +
            '<p>Análise baseada no treino que você acabou de finalizar</p>' +
        '</div>' +
        '<div class="prog-pos-body">' +
            relevantes.map(_progCardHTML).join('') +
            '<p class="prog-aviso">' +
                '💡 As sugestões são conservadoras e baseadas no seu histórico. ' +
                'Sempre ouça seu corpo e ajuste conforme necessário.' +
            '</p>' +
        '</div>' +
        '<div class="modal-footer">' +
            '<button class="btn-fechar" onclick="document.getElementById(\'modal-prog-pos\').remove()">✓ Entendido</button>' +
        '</div>';

    modal.appendChild(conteudo);
    document.body.appendChild(modal);
}

// =============================================
//  PAINEL GERAL (para evolucao.js)
// =============================================

function progPainelGeralHTML() {
    var sugestoes  = carregarSugestoes();
    var nomes      = Object.keys(sugestoes);
    var relevantes = nomes.filter(function(n) {
        return sugestoes[n] && sugestoes[n].action !== 'sem_dados';
    });

    if (relevantes.length === 0) {
        return '<p class="evol-empty">Nenhuma sugestão disponível ainda. ' +
               'Finalize alguns treinos para ver as recomendações.</p>';
    }

    // Ordenar por prioridade de ação
    var ordem = { aumentar: 0, mais_reps: 1, manter: 2, reduzir: 3, descansar: 4 };
    relevantes.sort(function(a, b) {
        return (ordem[sugestoes[a].action] || 5) - (ordem[sugestoes[b].action] || 5);
    });

    return '<div class="prog-painel">' +
        relevantes.map(function(n) { return _progCardHTML(sugestoes[n]); }).join('') +
    '</div>';
}
