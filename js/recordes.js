// =============================================
//  RECORDES PESSOAIS
//  Maior carga de cada exercício, calculada a partir do histórico.
//  Dependências: utils.js, historico-detalhado.js
// =============================================

var _recordesBase   = null; // recordes antes do treino em andamento
var _recordesSessao = {};   // batidos no treino em andamento

function formatarKg(kg) {
    return kg.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' kg';
}

/** { [exercício]: { peso, data } }, somando o histórico novo e o antigo. */
function calcularRecordes() {
    var recordes = {};
    var anotar = function(nome, peso, data) {
        if (peso > 0 && (!recordes[nome] || peso > recordes[nome].peso)) recordes[nome] = { peso: peso, data: data };
    };
    // Do mais antigo para o mais novo: em empate vale a primeira vez
    carregarHistoricoCompleto().sort(function(a, b) {
        return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    }).forEach(function(h) {
        (h.exercises || []).forEach(function(ex) {
            (ex.sets || []).forEach(function(s) { if (s.completed) anotar(ex.name, parseFloat(s.weight) || 0, h.date); });
        });
        (h.exercicios || []).forEach(function(texto) { // "Supino (3x40kg · 30reps)"
            var m = String(texto).match(/^(.*) \(\d+x([\d.]+)kg/);
            if (m) anotar(m[1], parseFloat(m[2]), h.date);
        });
    });
    return recordes;
}

function iniciarRecordesSessao() {
    _recordesBase   = calcularRecordes();
    _recordesSessao = {};
}

function recordeAtual(nome) {
    if (!_recordesBase) _recordesBase = calcularRecordes();
    return _recordesSessao[nome] || (_recordesBase[nome] || {}).peso || 0;
}

/** Avisa se a carga superou o recorde. Na primeira vez do exercício não há o que bater. */
function verificarRecorde(nome, peso, exercicioIdx) {
    var anterior = recordeAtual(nome);
    if (!anterior || !(peso > anterior)) return false;
    _recordesSessao[nome] = peso;
    var chip = document.getElementById('recorde_' + exercicioIdx);
    if (chip) {
        chip.textContent = '🏆 ' + formatarKg(peso);
        chip.classList.add('ex-chip--recorde');
    }
    mostrarNotificacao('🏆 Novo recorde! ' + nome + ': ' + formatarKg(peso) + ' (antes ' + formatarKg(anterior) + ')');
    if (navigator.vibrate) navigator.vibrate([100, 60, 100, 60, 250]);
    return true;
}

function recordesHTML() {
    var recordes = calcularRecordes();
    var nomes = Object.keys(recordes).sort(function(a, b) { return recordes[a].data < recordes[b].data ? 1 : -1; });
    if (nomes.length === 0) return '<p class="evol-empty">Registre cargas nos treinos para ver seus recordes.</p>';
    return '<div class="evol-tabela-wrap"><table class="evol-tabela recordes-tabela">' +
        '<thead><tr><th>Exercício</th><th>Carga</th><th>Data</th></tr></thead><tbody>' +
        nomes.map(function(n) {
            return '<tr><td>' + esc(n) + '</td><td>' + formatarKg(recordes[n].peso) + '</td><td>' + histFormatDateBR(recordes[n].data) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
}
