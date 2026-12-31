// =============================================
//  AGENDA SEMANAL
//  Permite configurar um treino para cada dia da semana.
//  localStorage key: marceloAgendaSemanal
//  Dependências: utils.js, historico-detalhado.js, dashboard.js
// =============================================

var AGENDA_KEY = 'marceloAgendaSemanal';

var AGENDA_DIAS = [
    { key: 'monday',    label: 'Segunda' },
    { key: 'tuesday',   label: 'Terça'   },
    { key: 'wednesday', label: 'Quarta'  },
    { key: 'thursday',  label: 'Quinta'  },
    { key: 'friday',    label: 'Sexta'   },
    { key: 'saturday',  label: 'Sábado'  },
    { key: 'sunday',    label: 'Domingo' }
];

// =============================================
//  STORAGE
// =============================================

function carregarAgenda() {
    try { return JSON.parse(localStorage.getItem(AGENDA_KEY) || 'null') || {}; }
    catch(e) { return {}; }
}

function salvarAgenda(agenda) {
    localStorage.setItem(AGENDA_KEY, JSON.stringify(agenda));
    if (typeof renderDashboard === 'function') renderDashboard();
}

// =============================================
//  HELPERS
// =============================================

/** Retorna a key do dia de hoje: 'monday' … 'sunday' */
function _agendaHojeKey() {
    var dow = new Date().getDay(); // 0=dom
    var map = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    return map[dow];
}

/** Retorna o ISO date de hoje: 'YYYY-MM-DD' */
function _agendaHojeISO() {
    return dataLocalISO();
}

/** Verifica se há registro V2 concluído hoje para um treino específico */
function _agendaTreinoConcluidoHoje(workoutName) {
    var hist  = carregarHistoricoV2();
    var hoje  = _agendaHojeISO();
    return hist.some(function(h) {
        return h.version === 2 && h.date === hoje &&
               h.workoutName === workoutName && (h.completedSets || 0) > 0;
    });
}

/** Verifica se treinou em algum treino hoje (qualquer) */
function _agendaTreinouHoje() {
    var hist = carregarHistoricoV2();
    var hoje = _agendaHojeISO();
    return hist.some(function(h) { return h.version === 2 && h.date === hoje; });
}

/**
 * Retorna o treino configurado para hoje (ou null).
 * { tipoIndex, treinoIndex, tipoNome, treinoNome, concluido }
 */
function agendaTreinoHoje() {
    var agenda = carregarAgenda();
    var hojeKey = _agendaHojeKey();
    var entrada = agenda[hojeKey];
    if (!entrada || entrada.type !== 'workout') return null;

    // Localizar o treino nos tipos
    var resultado = null;
    if (!todosTipos) return null;
    todosTipos.forEach(function(tipo, ti) {
        tipo.treinos.forEach(function(treino, tni) {
            if (!resultado &&
                tipo.id === entrada.workoutTypeId &&
                treino.id === entrada.workoutId) {
                resultado = {
                    tipoIndex:   ti,
                    treinoIndex: tni,
                    tipoNome:    tipo.nome,
                    treinoNome:  treino.nome,
                    treinoDesc:  treino.descricao || '',
                    concluido:   _agendaTreinoConcluidoHoje(treino.nome)
                };
            }
        });
    });
    return resultado;
}

/**
 * Retorna resumo semanal da agenda:
 * { planejados, descansos, concluidos }
 */
function _agendaResumoSemanal() {
    var agenda    = carregarAgenda();
    var hist      = carregarHistoricoV2();
    var hoje      = _agendaHojeISO();

    // Datas da semana (seg–dom)
    var dow = (new Date().getDay() + 6) % 7;
    var seg = new Date(); seg.setDate(new Date().getDate() - dow); seg.setHours(0,0,0,0);

    var planejados = 0, descansos = 0, concluidos = 0;

    AGENDA_DIAS.forEach(function(d, i) {
        var entrada = agenda[d.key];
        if (!entrada || entrada.type === 'none') return;
        if (entrada.type === 'rest') { descansos++; return; }
        if (entrada.type !== 'workout') return;
        planejados++;

        // Verificar se foi concluído neste dia da semana
        var dataAlvo = new Date(seg);
        dataAlvo.setDate(seg.getDate() + i);
        var isoAlvo = dataLocalISO(dataAlvo);
        if (isoAlvo > hoje) return; // Dia futuro

        var feito = hist.some(function(h) {
            return h.version === 2 && h.date === isoAlvo &&
                   (h.completedSets || 0) > 0;
        });
        if (feito) concluidos++;
    });

    return { planejados: planejados, descansos: descansos, concluidos: concluidos };
}

// =============================================
//  MODAL: VER / CONFIGURAR AGENDA
// =============================================

function verAgenda() {
    var modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modal-agenda';
    modal.addEventListener('click', function(e) {
        if (e.target === modal) _fecharAgenda();
    });

    var conteudo = document.createElement('div');
    conteudo.className = 'modal-content modal-agenda-content';
    conteudo.innerHTML = _agendaBuildModalHTML();

    modal.appendChild(conteudo);
    document.body.appendChild(modal);
}

function _fecharAgenda() {
    var m = document.getElementById('modal-agenda');
    if (m) m.remove();
}

// =============================================
//  HTML DO MODAL
// =============================================

function _agendaBuildModalHTML() {
    var agenda   = carregarAgenda();
    var hojeKey  = _agendaHojeKey();
    var resumo   = _agendaResumoSemanal();
    var hist     = carregarHistoricoV2();
    var hojeISO  = _agendaHojeISO();

    // Datas da semana para mostrar nos cards
    var dow = (new Date().getDay() + 6) % 7;
    var seg = new Date(); seg.setDate(new Date().getDate() - dow); seg.setHours(0,0,0,0);

    var diasHTML = AGENDA_DIAS.map(function(d, i) {
        var entrada  = agenda[d.key] || { type: 'none' };
        var isHoje   = d.key === hojeKey;
        var dataAlvo = new Date(seg); dataAlvo.setDate(seg.getDate() + i);
        var isoAlvo  = dataLocalISO(dataAlvo);
        var isPast   = isoAlvo < hojeISO;

        // Badge de estado
        var badgeHoje     = isHoje ? '<span class="ag-badge ag-badge--hoje">Hoje</span>' : '';
        var badgeDescanso = entrada.type === 'rest' ? '<span class="ag-badge ag-badge--rest">😴 Descanso</span>' : '';

        // Verificar se concluído
        var concluidoHoje = false;
        if (entrada.type === 'workout' && (isHoje || isPast)) {
            concluidoHoje = hist.some(function(h) {
                return h.version === 2 && h.date === isoAlvo && (h.completedSets || 0) > 0;
            });
        }
        var badgeConcluido = concluidoHoje
            ? '<span class="ag-badge ag-badge--done">✅ Concluído</span>' : '';

        // Nome do treino configurado
        var treinoNomeHTML = '';
        if (entrada.type === 'workout') {
            var ti = _agendaEncontrarTreino(entrada.workoutTypeId, entrada.workoutId);
            if (ti) {
                treinoNomeHTML = '<div class="ag-day-treino">' +
                    '<span class="ag-day-tipo">' + esc(ti.tipoNome) + '</span>' +
                    '<span class="ag-day-nome">' + esc(ti.treinoNome) + '</span>' +
                    '</div>';
            } else {
                treinoNomeHTML = '<div class="ag-day-treino ag-day-treino--inv">⚠️ Treino removido</div>';
            }
        }

        // Select de tipo
        var tiposOpts = '<option value="">— Tipo —</option>';
        if (todosTipos) {
            todosTipos.forEach(function(tipo) {
                var sel = entrada.workoutTypeId === tipo.id ? ' selected' : '';
                tiposOpts += '<option value="' + esc(tipo.id) + '"' + sel + '>' + esc(tipo.nome) + '</option>';
            });
        }

        // Select de treino (preenchido via JS após tipo selecionado)
        var treinosOpts = _agendaBuildTreinoOpts(entrada.workoutTypeId, entrada.workoutId);

        return (
            '<div class="ag-day-card' + (isHoje ? ' ag-day-card--hoje' : '') + (isPast && !isHoje ? ' ag-day-card--past' : '') + '"' +
                ' data-day="' + d.key + '">' +
                '<div class="ag-day-header">' +
                    '<span class="ag-day-label">' + esc(d.label) + '</span>' +
                    '<div class="ag-day-badges">' + badgeHoje + badgeConcluido + badgeDescanso + '</div>' +
                '</div>' +
                treinoNomeHTML +
                '<div class="ag-day-controls">' +
                    '<select class="ag-tipo-sel" data-day="' + d.key + '" ' +
                        'onchange="_agendaOnTipoChange(this)">' +
                        tiposOpts +
                    '</select>' +
                    '<select class="ag-treino-sel" data-day="' + d.key + '">' +
                        treinosOpts +
                    '</select>' +
                    '<button class="ag-btn-rest' + (entrada.type === 'rest' ? ' ativo' : '') + '" ' +
                        'onclick="_agendaToggleDescanso(\'' + d.key + '\')" ' +
                        'title="' + (entrada.type === 'rest' ? 'Remover descanso' : 'Marcar como descanso') + '">' +
                        (entrada.type === 'rest' ? '🏃 Treinar' : '😴 Descanso') +
                    '</button>' +
                '</div>' +
            '</div>'
        );
    }).join('');

    return (
        '<div class="modal-header">' +
            '<h2>📆 Agenda Semanal</h2>' +
            '<p>Configure os treinos de cada dia da semana</p>' +
        '</div>' +
        '<button class="evol-btn-fechar" onclick="_fecharAgenda()" aria-label="Fechar">✕</button>' +

        // Resumo
        '<div class="ag-resumo">' +
            '<div class="ag-res-item">' +
                '<span class="ag-res-val">' + resumo.planejados + '</span>' +
                '<span class="ag-res-label">Planejados</span>' +
            '</div>' +
            '<div class="ag-res-item">' +
                '<span class="ag-res-val ag-res-val--green">' + resumo.concluidos + '</span>' +
                '<span class="ag-res-label">Concluídos</span>' +
            '</div>' +
            '<div class="ag-res-item">' +
                '<span class="ag-res-val ag-res-val--muted">' + resumo.descansos + '</span>' +
                '<span class="ag-res-label">Descansos</span>' +
            '</div>' +
        '</div>' +

        '<div class="ag-dias-list">' + diasHTML + '</div>' +

        '<div class="modal-footer" style="display:flex;gap:10px;justify-content:flex-end;">' +
            '<button class="btn-fechar" onclick="_fecharAgenda()">Fechar</button>' +
            '<button class="btn-salvar" onclick="_agendaSalvarModal()">💾 Salvar agenda</button>' +
        '</div>'
    );
}

function _agendaBuildTreinoOpts(tipoId, treinoId) {
    var opts = '<option value="">— Treino —</option>';
    if (!tipoId || !todosTipos) return opts;
    var tipo = todosTipos.find(function(t) { return t.id === tipoId; });
    if (!tipo) return opts;
    tipo.treinos.forEach(function(treino) {
        var sel = treinoId === treino.id ? ' selected' : '';
        opts += '<option value="' + esc(treino.id) + '"' + sel + '>' + esc(treino.nome) + '</option>';
    });
    return opts;
}

function _agendaEncontrarTreino(tipoId, treinoId) {
    if (!todosTipos || !tipoId || !treinoId) return null;
    var resultado = null;
    todosTipos.forEach(function(tipo, ti) {
        tipo.treinos.forEach(function(treino) {
            if (!resultado && tipo.id === tipoId && treino.id === treinoId) {
                resultado = { tipoNome: tipo.nome, treinoNome: treino.nome };
            }
        });
    });
    return resultado;
}

// =============================================
//  HANDLERS DO MODAL
// =============================================

function _agendaOnTipoChange(sel) {
    var dayKey  = sel.getAttribute('data-day');
    var tipoId  = sel.value;
    var card    = document.querySelector('.ag-day-card[data-day="' + dayKey + '"]');
    if (!card) return;
    var treinoSel = card.querySelector('.ag-treino-sel');
    if (treinoSel) treinoSel.innerHTML = _agendaBuildTreinoOpts(tipoId, '');
}

function _agendaToggleDescanso(dayKey) {
    var agenda = _agendaLerCards(); // não perde o que já foi escolhido nos outros dias
    if ((agenda[dayKey] || {}).type === 'rest') {
        delete agenda[dayKey];
    } else {
        agenda[dayKey] = { type: 'rest' };
    }
    salvarAgenda(agenda);
    // Re-render modal in place
    var conteudo = document.querySelector('#modal-agenda .modal-content');
    if (conteudo) conteudo.innerHTML = _agendaBuildModalHTML();
}

/** Agenda salva + o que está selecionado na tela. */
function _agendaLerCards() {
    var agenda = carregarAgenda();
    var cards  = document.querySelectorAll('.ag-day-card');

    cards.forEach(function(card) {
        var dayKey    = card.getAttribute('data-day');
        var tipoSel   = card.querySelector('.ag-tipo-sel');
        var treinoSel = card.querySelector('.ag-treino-sel');
        if (!tipoSel || !treinoSel) return;

        var tipoId   = tipoSel.value;
        var treinoId = treinoSel.value;

        // Se já é descanso, manter (toggle cuida disso)
        if ((agenda[dayKey] || {}).type === 'rest') return;

        if (tipoId && treinoId) {
            agenda[dayKey] = { type: 'workout', workoutTypeId: tipoId, workoutId: treinoId };
        } else {
            delete agenda[dayKey];
        }
    });
    return agenda;
}

function _agendaSalvarModal() {
    salvarAgenda(_agendaLerCards());
    mostrarNotificacao('📆 Agenda salva!');
    _fecharAgenda();
}
