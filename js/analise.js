// =============================================
//  ANÁLISE INTELIGENTE DE TREINO
//  Motor local de insights baseado em regras.
//  Sem API externa. Usa apenas localStorage.
//  Dependências: historico-detalhado.js, evolucao.js, utils.js
// =============================================

// ── Mapa de palavras-chave → grupo muscular ──
var _ANALISE_MUSCULOS = {
    'peito':      ['supino', 'crucifixo', 'voador', 'crossover', 'pec deck', 'peitoral', 'peito'],
    'costas':     ['puxada', 'remada', 'serrote', 'pulldown', 'pulley', 'barra fixa', 'levantamento terra', 'costas'],
    'pernas':     ['agachamento', 'leg press', 'cadeira extensora', 'cadeira flexora', 'mesa flexora', 'hack squat', 'afundo', 'stiff', 'romeno', 'panturrilha', 'glúteo', 'gluteo', 'pernas', 'coxa'],
    'ombros':     ['desenvolvimento', 'elevação lateral', 'elevacao lateral', 'elevação frontal', 'elevacao frontal', 'crucifixo invertido', 'posterior', 'arnold', 'ombro'],
    'bíceps':     ['rosca direta', 'rosca alternada', 'rosca martelo', 'rosca concentrada', 'rosca scott', 'bíceps', 'biceps', 'curl'],
    'tríceps':    ['tríceps', 'triceps', 'francês', 'frances', 'testa', 'paralela', 'mergulho', 'dips', 'skull'],
    'abdômen':    ['abdominal', 'prancha', 'crunch', 'vacuum', 'abdomen', 'abdômen', 'core'],
    'trapézio':   ['encolhimento', 'trapézio', 'trapezio', 'shrug']
};

// =============================================
//  UTILITÁRIOS INTERNOS
// =============================================

function _anISOWeek(dateStr) {
    return _evISOWeek(dateStr); // mesma regra da tela de Evolução (semana ISO)
}

function _anDiasDesde(dateStr) {
    if (!dateStr) return null;
    // Meio-dia dos dois lados: conta dias do calendário, não blocos de 24h
    var diff = new Date(dataLocalISO() + 'T12:00:00') - new Date(dateStr + 'T12:00:00');
    return Math.round(diff / 86400000);
}

function _anNomeMuscHtml(grupo) {
    var labels = {
        'peito': 'Peito', 'costas': 'Costas', 'pernas': 'Pernas',
        'ombros': 'Ombros', 'bíceps': 'Bíceps', 'tríceps': 'Tríceps',
        'abdômen': 'Abdômen', 'trapézio': 'Trapézio'
    };
    return labels[grupo] || grupo;
}

function _anDetectarMusculo(nomeEx) {
    var lower = nomeEx.toLowerCase();
    var grupos = Object.keys(_ANALISE_MUSCULOS);
    // Vale o termo mais específico: "crucifixo invertido" é ombro, não peito
    var melhor = null, tamanho = 0;
    for (var i = 0; i < grupos.length; i++) {
        var kwList = _ANALISE_MUSCULOS[grupos[i]];
        for (var j = 0; j < kwList.length; j++) {
            if (kwList[j].length > tamanho && lower.indexOf(kwList[j]) !== -1) {
                melhor  = grupos[i];
                tamanho = kwList[j].length;
            }
        }
    }
    return melhor;
}

function _anConfiancaLabel(nivel) {
    var cfg = {
        alto:  { cls: 'analise-conf--alto',  txt: 'Alta confiança'   },
        medio: { cls: 'analise-conf--medio', txt: 'Média confiança'  },
        baixo: { cls: 'analise-conf--baixo', txt: 'Baixa confiança'  }
    };
    var c = cfg[nivel] || cfg.baixo;
    return '<span class="analise-conf ' + c.cls + '">' + c.txt + '</span>';
}

// =============================================
//  MOTOR DE ANÁLISE — FUNÇÕES DE REGRA
// =============================================

/**
 * Frequência semanal — treinos esta semana vs semana anterior.
 */
function _anFreqSemanal(v2List) {
    if (v2List.length === 0) return null;
    var mapaContagem = {};
    v2List.forEach(function(h) {
        var w = _anISOWeek(h.date);
        mapaContagem[w] = (mapaContagem[w] || 0) + 1;
    });
    var semanas = Object.keys(mapaContagem).sort();
    var semAtual  = _anISOWeek(dataLocalISO());
    var semAnt    = (function() {
        var d = new Date(); d.setDate(d.getDate() - 7);
        return _anISOWeek(dataLocalISO(d));
    }());
    var qtdAtual  = mapaContagem[semAtual] || 0;
    var qtdAnt    = mapaContagem[semAnt]   || 0;
    var confianca = semanas.length >= 4 ? 'alto' : semanas.length >= 2 ? 'medio' : 'baixo';

    var mensagem, tipo;
    if (qtdAtual === 0) {
        mensagem = 'Você ainda não treinou nesta semana.';
        tipo = 'neutro';
    } else if (qtdAtual >= 4) {
        mensagem = 'Você treinou ' + qtdAtual + ' vezes nesta semana. Boa consistência!';
        tipo = 'positivo';
    } else if (qtdAtual >= 2) {
        mensagem = 'Você treinou ' + qtdAtual + ' vezes nesta semana.';
        tipo = 'neutro';
    } else {
        mensagem = 'Você treinou ' + qtdAtual + ' vez nesta semana. Tente manter ao menos 2–3 sessões.';
        tipo = 'neutro';
    }

    if (qtdAnt > 0) {
        if (qtdAtual > qtdAnt) {
            mensagem += ' Isso é mais do que na semana passada (' + qtdAnt + ' treinos).';
        } else if (qtdAtual < qtdAnt && qtdAtual > 0) {
            mensagem += ' Na semana passada você fez ' + qtdAnt + ' treinos.';
        }
    }

    return {
        titulo:    '📅 Frequência semanal',
        mensagem:  mensagem,
        tipo:      tipo,
        confianca: confianca,
        icone:     '📅'
    };
}

/**
 * Volume semanal — volume esta semana vs semana anterior.
 */
function _anVolumeSemanal(v2List) {
    if (v2List.length === 0) return null;
    var mapaVol = {};
    v2List.forEach(function(h) {
        var w = _anISOWeek(h.date);
        mapaVol[w] = (mapaVol[w] || 0) + (h.totalVolume || 0);
    });
    var semanas = Object.keys(mapaVol).sort();
    var semAtual = _anISOWeek(dataLocalISO());
    var semAnt   = (function() {
        var d = new Date(); d.setDate(d.getDate() - 7);
        return _anISOWeek(dataLocalISO(d));
    }());
    var volAtual = mapaVol[semAtual] || 0;
    var volAnt   = mapaVol[semAnt]   || 0;
    var confianca = semanas.length >= 4 ? 'alto' : semanas.length >= 2 ? 'medio' : 'baixo';

    if (volAtual === 0 && volAnt === 0) return null;

    var mensagem, tipo;
    if (volAtual === 0) {
        mensagem = 'Sem volume registrado nesta semana ainda.';
        tipo = 'neutro';
    } else if (volAnt === 0) {
        mensagem = 'Volume desta semana: ' + histFormatVolume(volAtual) + '.';
        tipo = 'neutro';
    } else {
        var diff = ((volAtual - volAnt) / Math.max(volAnt, 1)) * 100;
        var diffStr = (diff >= 0 ? '+' : '') + Math.round(diff) + '%';
        if (diff > 5) {
            mensagem = 'Volume desta semana (' + histFormatVolume(volAtual) + ') subiu ' + diffStr + ' em relação à semana passada.';
            tipo = 'positivo';
        } else if (diff < -15) {
            mensagem = 'Volume desta semana (' + histFormatVolume(volAtual) + ') caiu ' + Math.abs(Math.round(diff)) + '% em relação à semana passada. Pode ser sinal de desgaste ou agenda apertada.';
            tipo = 'alerta';
        } else {
            mensagem = 'Volume desta semana (' + histFormatVolume(volAtual) + ') está estável em relação à semana passada (' + diffStr + ').';
            tipo = 'neutro';
        }
    }
    return { titulo: '📦 Volume semanal', mensagem: mensagem, tipo: tipo, confianca: confianca, icone: '📦' };
}

/**
 * Exercícios com evolução — carga ou volume subindo.
 */
function _anExerciciosEvoluindo(mapaEx) {
    var evoluindo = [];
    Object.keys(mapaEx).forEach(function(nome) {
        var sessoes = mapaEx[nome];
        if (sessoes.length < 3) return;
        var ultimas2 = sessoes.slice(-2);
        var ant2     = sessoes.slice(-4, -2);
        if (ant2.length === 0) return;

        var mediaVolAnt = ant2.reduce(function(a, s) { return a + s.volume; }, 0) / ant2.length;
        var mediaVolRec = ultimas2.reduce(function(a, s) { return a + s.volume; }, 0) / ultimas2.length;
        var pctVol = mediaVolAnt > 0 ? ((mediaVolRec - mediaVolAnt) / mediaVolAnt) * 100 : 0;

        var maxPesoAnt = ant2.reduce(function(a, s) { return Math.max(a, s.maxPeso); }, 0);
        var maxPesoRec = ultimas2.reduce(function(a, s) { return Math.max(a, s.maxPeso); }, 0);
        var subindoCarga = maxPesoRec > maxPesoAnt && maxPesoAnt > 0;

        if (pctVol > 8 || subindoCarga) {
            evoluindo.push({
                nome: nome,
                pctVol: Math.round(pctVol),
                subindoCarga: subindoCarga,
                cargaAtual: maxPesoRec,
                cargaAnt: maxPesoAnt
            });
        }
    });
    evoluindo.sort(function(a, b) { return b.pctVol - a.pctVol; });

    if (evoluindo.length === 0) return null;

    var top = evoluindo.slice(0, 3);
    var linhas = top.map(function(e) {
        var partes = [];
        if (e.subindoCarga) partes.push('carga subiu de ' + e.cargaAnt + ' kg para ' + e.cargaAtual + ' kg');
        if (e.pctVol > 8)   partes.push('volume +' + e.pctVol + '%');
        return '<strong>' + esc(e.nome) + '</strong>: ' + partes.join(', ');
    });
    var extras = evoluindo.length > 3 ? ' Mais ' + (evoluindo.length - 3) + ' exercício(s) também evoluindo.' : '';
    return {
        titulo:    '🚀 Exercícios em evolução',
        mensagem:  linhas.join('<br>') + extras,
        tipo:      'positivo',
        confianca: evoluindo.length >= 3 ? 'alto' : 'medio',
        icone:     '🚀'
    };
}

/**
 * Exercícios estagnados — sem aumento há ≥ 3 sessões recentes.
 */
function _anExerciciosEstagnados(mapaEx) {
    var estagnados = [];
    Object.keys(mapaEx).forEach(function(nome) {
        var sessoes = mapaEx[nome];
        if (sessoes.length < 4) return;
        var recentes = sessoes.slice(-4);
        var pesos    = recentes.map(function(s) { return s.maxPeso; });
        var vols     = recentes.map(function(s) { return s.volume; });
        var maxPeso  = Math.max.apply(null, pesos);
        var minPeso  = Math.min.apply(null, pesos);
        var maxVol   = Math.max.apply(null, vols);
        var minVol   = Math.min.apply(null, vols);
        var variaPeso = maxPeso > 0 ? (maxPeso - minPeso) / maxPeso : 0;
        var variaVol  = maxVol  > 0 ? (maxVol - minVol)  / maxVol  : 0;
        if (variaPeso < 0.03 && variaVol < 0.05 && maxPeso > 0) {
            estagnados.push(nome);
        }
    });
    if (estagnados.length === 0) return null;
    var top = estagnados.slice(0, 4).map(function(n) { return '<strong>' + esc(n) + '</strong>'; });
    return {
        titulo:    '⏸️ Exercícios estagnados',
        mensagem:  'Carga e volume praticamente sem alteração nas últimas 4 sessões: ' + top.join(', ') + '. Considere ajustar a carga, o número de séries ou o tempo de descanso.',
        tipo:      'alerta',
        confianca: 'medio',
        icone:     '⏸️'
    };
}

/**
 * Músculos possivelmente negligenciados — sem treino nas últimas 2 semanas.
 */
function _anMusculosNegligenciados(v2List) {
    if (v2List.length < 4) return null;

    var limiteData = new Date();
    limiteData.setDate(limiteData.getDate() - 14);
    var limStr = dataLocalISO(limiteData);

    var gruposRecentes = {};
    var gruposTotais   = {};

    v2List.forEach(function(h) {
        var recente = h.date >= limStr;
        if (!Array.isArray(h.exercises)) return;
        h.exercises.forEach(function(ex) {
            if (!ex.completedSets) return; // estava no treino, mas não foi feito
            var g = _anDetectarMusculo(ex.name || '');
            if (!g) return;
            gruposTotais[g] = true;
            if (recente) gruposRecentes[g] = true;
        });
    });

    var negligenciados = Object.keys(gruposTotais).filter(function(g) {
        return !gruposRecentes[g];
    });

    if (negligenciados.length === 0) return null;

    var nomes = negligenciados.map(function(g) {
        return '<strong>' + _anNomeMuscHtml(g) + '</strong>';
    });

    return {
        titulo:    '⚠️ Grupos pouco treinados',
        mensagem:  nomes.join(', ') + (negligenciados.length === 1 ? ' não aparece' : ' não aparecem') + ' nos seus registros das últimas 2 semanas.',
        tipo:      'alerta',
        confianca: v2List.length >= 8 ? 'alto' : 'medio',
        icone:     '⚠️'
    };
}

/**
 * Consistência — dias desde o último treino e sequência semanal.
 */
function _anConsistencia(v2List) {
    if (v2List.length === 0) return null;
    var ordenado = v2List.slice().sort(function(a, b) {
        return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
    var ultimoDate = ordenado[ordenado.length - 1].date;
    var diasDesde  = _anDiasDesde(ultimoDate);

    // Contar semanas consecutivas com pelo menos 1 treino
    var semanas = {};
    v2List.forEach(function(h) { semanas[_anISOWeek(h.date)] = true; });
    var semList = Object.keys(semanas).sort().reverse();
    var seqSemanas = 0;
    var hoje = new Date();
    var verificar = hoje;
    // Semana atual ainda sem treino não quebra a sequência: conta a partir da anterior
    if (!semanas[_anISOWeek(dataLocalISO(hoje))]) {
        verificar = new Date(hoje);
        verificar.setDate(verificar.getDate() - 7);
    }
    for (var i = 0; i < semList.length; i++) {
        var esperada = _anISOWeek(dataLocalISO(verificar));
        if (semList[i] === esperada) {
            seqSemanas++;
            verificar = new Date(verificar);
            verificar.setDate(verificar.getDate() - 7);
        } else { break; }
    }

    var mensagem, tipo;
    if (diasDesde === 0) {
        mensagem = 'Você treinou hoje!';
        tipo = 'positivo';
    } else if (diasDesde === 1) {
        mensagem = 'Você treinou ontem.';
        tipo = 'positivo';
    } else if (diasDesde <= 3) {
        mensagem = 'Você está há ' + diasDesde + ' dias sem registrar um treino.';
        tipo = 'neutro';
    } else if (diasDesde <= 6) {
        mensagem = 'Você está há ' + diasDesde + ' dias sem registrar um treino. Que tal voltar em breve?';
        tipo = 'alerta';
    } else {
        mensagem = 'Você está há ' + diasDesde + ' dias sem registrar um treino. Retomar com volume moderado é o ideal.';
        tipo = 'alerta';
    }

    if (seqSemanas >= 3) {
        mensagem += ' ' + seqSemanas + ' semana(s) consecutiva(s) com treino — ótima constância!';
        tipo = 'positivo';
    } else if (seqSemanas === 2) {
        mensagem += ' 2 semanas seguidas treinando.';
    }

    return {
        titulo:    '🔥 Consistência',
        mensagem:  mensagem,
        tipo:      tipo,
        confianca: v2List.length >= 6 ? 'alto' : 'medio',
        icone:     '🔥'
    };
}

/**
 * Alerta de queda de desempenho — volume médio das últimas 2 semanas
 * caiu mais de 25% em relação às 2 semanas anteriores.
 */
function _anAlertaQueda(v2List) {
    if (v2List.length < 4) return null;
    var agora = new Date();
    var lim14 = new Date(agora); lim14.setDate(lim14.getDate() - 14);
    var lim28 = new Date(agora); lim28.setDate(lim28.getDate() - 28);
    var lim14s = dataLocalISO(lim14);
    var lim28s = dataLocalISO(lim28);
    var hoje   = dataLocalISO(agora);

    var volRecente  = 0, ctRecente  = 0;
    var volAnterior = 0, ctAnterior = 0;

    v2List.forEach(function(h) {
        if (h.date >= lim14s && h.date <= hoje) { volRecente  += h.totalVolume || 0; ctRecente++; }
        else if (h.date >= lim28s && h.date < lim14s) { volAnterior += h.totalVolume || 0; ctAnterior++; }
    });

    if (ctAnterior === 0 || ctRecente === 0) return null;
    var mediaRec = volRecente  / ctRecente;
    var mediaAnt = volAnterior / ctAnterior;
    if (mediaAnt < 1) return null;
    var queda = (mediaAnt - mediaRec) / mediaAnt;
    if (queda < 0.25) return null;

    return {
        titulo:    '📉 Queda de desempenho',
        mensagem:  'A média de volume por treino caiu ' + Math.round(queda * 100) + '% nas últimas 2 semanas em comparação às 2 semanas anteriores. Se houver cansaço acumulado, considere uma semana de volume reduzido.',
        tipo:      'alerta',
        confianca: 'medio',
        icone:     '📉'
    };
}

/**
 * Alerta de concentração excessiva num único grupo muscular.
 */
function _anAlertaConcentracao(v2List) {
    if (v2List.length < 4) return null;

    var limiteData = new Date(); limiteData.setDate(limiteData.getDate() - 14);
    var limStr = dataLocalISO(limiteData);

    var contagemEx = {};
    var totalExContados = 0;

    v2List.forEach(function(h) {
        if (h.date < limStr) return;
        if (!Array.isArray(h.exercises)) return;
        h.exercises.forEach(function(ex) {
            if (!ex.completedSets) return; // estava no treino, mas não foi feito
            var g = _anDetectarMusculo(ex.name || '');
            if (!g) return;
            contagemEx[g] = (contagemEx[g] || 0) + 1;
            totalExContados++;
        });
    });

    if (totalExContados < 8) return null;

    var dominante = null, maxCt = 0;
    Object.keys(contagemEx).forEach(function(g) {
        if (contagemEx[g] > maxCt) { maxCt = contagemEx[g]; dominante = g; }
    });

    if (!dominante) return null;
    var pct = (maxCt / totalExContados) * 100;
    if (pct < 45) return null;

    return {
        titulo:    '⚖️ Concentração de treino',
        mensagem:  Math.round(pct) + '% dos exercícios recentes foram de <strong>' + _anNomeMuscHtml(dominante) + '</strong>. Variar os grupos musculares ajuda no desenvolvimento equilibrado.',
        tipo:      'alerta',
        confianca: 'medio',
        icone:     '⚖️'
    };
}

// =============================================
//  ORQUESTRADOR — GERAR TODOS OS INSIGHTS
// =============================================

function analisarTreino() {
    var hist   = carregarHistoricoV2();
    var v2List = hist.filter(function(h) { return h.version === 2; });
    var mapaEx = _evExtrairMapa(hist);  // reutiliza função de evolucao.js

    var insights = [];

    // 1. Consistência (sempre primeiro)
    var cons = _anConsistencia(v2List);
    if (cons) insights.push(cons);

    // 2. Frequência semanal
    var freq = _anFreqSemanal(v2List);
    if (freq) insights.push(freq);

    // 3. Volume semanal
    var vol = _anVolumeSemanal(v2List);
    if (vol) insights.push(vol);

    // 4. Exercícios evoluindo
    var evol = _anExerciciosEvoluindo(mapaEx);
    if (evol) insights.push(evol);

    // 5. Exercícios estagnados
    var estag = _anExerciciosEstagnados(mapaEx);
    if (estag) insights.push(estag);

    // 6. Músculos negligenciados
    var neg = _anMusculosNegligenciados(v2List);
    if (neg) insights.push(neg);

    // 7. Alerta de queda
    var queda = _anAlertaQueda(v2List);
    if (queda) insights.push(queda);

    // 8. Alerta de concentração
    var conc = _anAlertaConcentracao(v2List);
    if (conc) insights.push(conc);

    return { insights: insights, totalSessoes: v2List.length };
}

// =============================================
//  RENDERIZAÇÃO DO MODAL
// =============================================

function verAnalise() {
    var modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modal-analise';
    modal.addEventListener('click', function(e) {
        if (e.target === modal) _fecharAnalise();
    });

    var conteudo = document.createElement('div');
    conteudo.className = 'modal-content modal-analise-content';
    conteudo.innerHTML = _buildAnaliseHTML();

    modal.appendChild(conteudo);
    document.body.appendChild(modal);
}

function _fecharAnalise() {
    var m = document.getElementById('modal-analise');
    if (m) m.remove();
}

function _buildAnaliseHTML() {
    return '' +
        '<div class="modal-header">' +
            '<h2>🧠 Análise do Treino</h2>' +
            '<p>Insights gerados a partir do seu histórico local</p>' +
        '</div>' +
        '<button class="analise-btn-fechar" onclick="_fecharAnalise()" aria-label="Fechar">✕</button>' +
        '<section class="analise-aviso-section">' +
            '<p class="analise-aviso-txt">ℹ️ Esta análise usa apenas os dados registrados no app e regras locais. Não substitui orientação de profissional de educação física ou médica.</p>' +
        '</section>' +
        '<div id="analise-resultado-container">' +
            _renderAnaliseResultado() +
        '</div>';
}

function _renderAnaliseResultado() {
    var resultado = analisarTreino();
    var insights  = resultado.insights;
    var total     = resultado.totalSessoes;

    if (total === 0) {
        return '<div class="analise-sem-dados">' +
            '<span class="analise-sem-dados-icone">📋</span>' +
            '<p>Ainda não há treinos registrados no histórico.</p>' +
            '<p class="analise-sem-dados-sub">Finalize pelo menos um treino para começar a ver análises.</p>' +
            '</div>';
    }

    if (total < 3) {
        return '<div class="analise-sem-dados">' +
            '<span class="analise-sem-dados-icone">📊</span>' +
            '<p>Ainda não há dados suficientes para análise completa.</p>' +
            '<p class="analise-sem-dados-sub">Você tem ' + total + ' treino(s) registrado(s). Continue treinando para ver insights mais completos.</p>' +
            '</div>' +
            _renderCards(insights);
    }

    return '<div class="analise-total-badge">' + total + ' treinos analisados</div>' +
           _renderCards(insights);
}

function _renderCards(insights) {
    if (!insights || insights.length === 0) {
        return '<div class="analise-sem-dados">' +
            '<span class="analise-sem-dados-icone">✅</span>' +
            '<p>Nenhum insight gerado com os dados atuais.</p>' +
            '</div>';
    }
    return '<div class="analise-cards-grid">' +
        insights.map(function(ins) {
            var tipoCls = 'analise-card--' + (ins.tipo || 'neutro');
            return '<div class="analise-card ' + tipoCls + '">' +
                '<div class="analise-card-header">' +
                    '<span class="analise-card-titulo">' + esc(ins.titulo) + '</span>' +
                    _anConfiancaLabel(ins.confianca) +
                '</div>' +
                '<p class="analise-card-msg">' + ins.mensagem + '</p>' +
                '</div>';
        }).join('') +
        '</div>';
}
