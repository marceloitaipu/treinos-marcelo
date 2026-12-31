// =============================================
//  NAVEGACAO PRINCIPAL — TIPOS E CARDS
//  Renderiza os botoes de tipo e os cards de treino na tela principal.
//  Dependencias: utils.js, storage.js, data.js
// =============================================

function carregarTreinos() {
    const tipoSelector = document.getElementById('tipoSelector');
    tipoSelector.innerHTML = '';

    todosTipos.forEach((tipo, index) => {
        const btn = document.createElement('button');
        btn.className = 'tipo-btn' + (index === tipoAtualIndex ? ' active' : '');
        btn.textContent = tipo.nome;
        btn.onclick = () => selecionarTipo(index);
        tipoSelector.appendChild(btn);
    });

    carregarTreinosTipo(tipoAtualIndex);
}

function selecionarTipo(index) {
    tipoAtualIndex = index;
    document.querySelectorAll('.tipo-btn').forEach((btn, i) => {
        btn.classList.toggle('active', i === index);
    });
    carregarTreinosTipo(index);
}

function carregarTreinosTipo(tipoIndex) {
    const container = document.getElementById('treinosContainer');
    const tipo = todosTipos[tipoIndex];
    container.innerHTML = '';

    tipo.treinos.forEach((treino, index) => {
        const card = document.createElement('div');
        card.className = 'treino-card ' + treino.classe;
        const _cids = obterIds(tipoIndex, index);

        // Contar exercícios concluídos (suporta novo formato sets_ e legado concluido_)
        var totalConcluidos = 0;
        treino.exercicios.forEach(function(_, i) {
            var setsRaw = localStorage.getItem('sets_' + _cids.tipoId + '_' + _cids.treinoId + '_' + i);
            if (setsRaw) {
                try {
                    var sets = JSON.parse(setsRaw);
                    if (sets.length > 0 && sets.every(function(s) { return s.completed; })) totalConcluidos++;
                } catch(e) {}
            } else if (localStorage.getItem('concluido_' + _cids.tipoId + '_' + _cids.treinoId + '_' + i) === 'true') {
                totalConcluidos++;
            }
        });
        const progresso = treino.exercicios.length > 0
            ? Math.round((totalConcluidos / treino.exercicios.length) * 100) : 0;

        var exCount = treino.exercicios.length;
        card.innerHTML = `
            <div class="treino-header">
                <div class="treino-letra">${esc(treino.letra)}</div>
                <div class="treino-info">
                    <h3>${esc(treino.nome)}</h3>
                    <p>${esc(treino.descricao)}</p>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px;">
                        <span class="treino-count-badge">💪 ${exCount} ex.</span>
                        ${progresso > 0 ? `<span class="serie-badge ${progresso === 100 ? 'completo' : ''}">
                            ${progresso === 100 ? '✅' : '🔥'} ${progresso}%
                        </span>` : ''}
                    </div>
                </div>
            </div>
            <div class="treino-prog-bar-wrap">
                <div class="treino-prog-bar-fill" style="width:${progresso}%"></div>
            </div>
            <div class="treino-actions">
                <button class="btn-iniciar" onclick="iniciarTreino(${index})">
                    ▶ Iniciar
                </button>
                <button class="btn-edit" onclick="editarTreino(${index})" title="Editar treino">
                    ✏️
                </button>
                <button class="btn-edit" onclick="abrirMenuTreino(${index})" title="Duplicar, mover ou excluir" aria-label="Mais opções">
                    ⋮
                </button>
            </div>
        `;

        container.appendChild(card);
    });
}

// =============================================
//  DUPLICAR, MOVER E EXCLUIR TREINO
// =============================================

function proximaLetraTreino(tipo) {
    const usadas = tipo.treinos.map(t => t.letra);
    return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(l => !usadas.includes(l)) || 'Z';
}

function abrirMenuTreino(index) {
    const treinos = todosTipos[tipoAtualIndex].treinos;
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.addEventListener('click', e => { if (e.target === modal) fecharModal(); });
    modal.innerHTML = `
        <div class="modal-content menu-treino">
            <div class="modal-header"><h2>${esc(treinos[index].nome)}</h2></div>
            <button onclick="moverTreino(${index}, -1)" ${index === 0 ? 'disabled' : ''}>⬆️ Mover para cima</button>
            <button onclick="moverTreino(${index}, 1)" ${index === treinos.length - 1 ? 'disabled' : ''}>⬇️ Mover para baixo</button>
            <button onclick="duplicarTreino(${index})">📄 Duplicar</button>
            <button class="menu-treino--excluir" onclick="excluirTreino(${index})">🗑️ Excluir</button>
            <button onclick="fecharModal()">Cancelar</button>
        </div>`;
    document.body.appendChild(modal);
}

function _treinosAlterados(mensagem) {
    salvarTodosOsTreinos();
    fecharModal();
    carregarTreinosTipo(tipoAtualIndex);
    renderDashboard();
    mostrarNotificacao(mensagem);
}

// As séries e a agenda usam o id do treino, então a posição pode mudar à vontade
function moverTreino(index, passo) {
    const treinos = todosTipos[tipoAtualIndex].treinos;
    const destino = index + passo;
    if (destino < 0 || destino >= treinos.length) return;
    treinos.splice(destino, 0, treinos.splice(index, 1)[0]);
    _treinosAlterados('↕️ Ordem dos treinos atualizada!');
}

function duplicarTreino(index) {
    const tipo     = todosTipos[tipoAtualIndex];
    const original = tipo.treinos[index];
    const copia    = JSON.parse(JSON.stringify(original));
    copia.id    = gerarId();
    copia.letra = proximaLetraTreino(tipo);
    copia.nome  = original.nome + ' (cópia)';
    tipo.treinos.splice(index + 1, 0, copia);

    // Leva cargas, repetições e metas; troca feita só no treino em andamento não vai junto
    const trocas = carregarSubstituicoes(original.id);
    copia.exercicios.forEach((_, i) => {
        const troca = trocas[i];
        const sets  = troca && !troca.permanent ? troca.seriesOriginais : loadSets(tipo.id, original.id, i);
        saveSets(tipo.id, copia.id, i, sets.map(s => ({ weight: s.weight, reps: s.reps, completed: false })));
    });
    const config = carregarConfigExercicios();
    if (config.metas[original.id]) {
        config.metas[copia.id] = JSON.parse(JSON.stringify(config.metas[original.id]));
        salvarConfigExercicios(config);
    }
    _treinosAlterados('📄 Treino duplicado! Toque em ✏️ para mudar o nome.');
}

function excluirTreino(index) {
    const tipo   = todosTipos[tipoAtualIndex];
    const treino = tipo.treinos[index];
    if (tipo.treinos.length <= 1) {
        mostrarNotificacao('⚠️ É o único treino deste tipo. Use "Deletar Tipo".', 'warning');
        return;
    }
    if (!confirm(`Excluir "${treino.nome}"?\n\nAs cargas e metas dele serão apagadas. O histórico de treinos feitos continua.`)) return;
    treino.exercicios.forEach((_, i) => clearSets(tipo.id, treino.id, i));
    esquecerTreino(treino.id);
    tipo.treinos.splice(index, 1);
    _treinosAlterados('🗑️ Treino excluído!');
}

/** Apaga metas e trocas de um treino que deixou de existir. */
function esquecerTreino(treinoId) {
    salvarSubstituicoes(treinoId, {});
    const config = carregarConfigExercicios();
    delete config.metas[treinoId];
    salvarConfigExercicios(config);
}
