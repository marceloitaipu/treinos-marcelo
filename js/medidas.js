// =============================================
//  PESO CORPORAL E MEDIDAS
//  localStorage key: marceloMedidas
//    [{ date: 'yyyy-mm-dd', peso, cintura, ... }] — um registro por dia
//  Dependências: utils.js, historico-detalhado.js
// =============================================

var MEDIDAS_KEY = 'marceloMedidas';
var MEDIDAS_CAMPOS = [
    { key: 'peso',    nome: 'Peso',    un: 'kg', max: 400 },
    { key: 'gordura', nome: 'Gordura', un: '%',  max: 80  },
    { key: 'cintura', nome: 'Cintura', un: 'cm', max: 300 },
    { key: 'quadril', nome: 'Quadril', un: 'cm', max: 300 },
    { key: 'peito',   nome: 'Peito',   un: 'cm', max: 300 },
    { key: 'braco',   nome: 'Braço',   un: 'cm', max: 100 },
    { key: 'coxa',    nome: 'Coxa',    un: 'cm', max: 150 }
];
var _medidaAtiva = 'peso';

/** Lista por data, da mais antiga para a mais recente. */
function carregarMedidas() {
    try {
        var lista = JSON.parse(localStorage.getItem(MEDIDAS_KEY) || '[]');
        return Array.isArray(lista) ? lista.filter(function(m) { return m && m.date; })
            .sort(function(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }) : [];
    } catch(e) { return []; }
}

function salvarMedidas(lista) {
    localStorage.setItem(MEDIDAS_KEY, JSON.stringify(lista));
    nuvemAgendar();
}

function _medidaFormatar(valor, campo) {
    return valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' ' + campo.un;
}

function verMedidas() {
    var modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modal-medidas';
    modal.addEventListener('click', function(e) { if (e.target === modal) modal.remove(); });
    modal.innerHTML = '<div class="modal-content form-compacto" id="medidas-conteudo"></div>';
    document.body.appendChild(modal);
    _medidasRender();
}

function _medidasRender() {
    var lista = carregarMedidas();
    var hoje  = dataLocalISO();
    document.getElementById('medidas-conteudo').innerHTML =
        '<div class="modal-header"><h2>⚖️ Peso e medidas</h2><p>Preencha só o que mediu</p></div>' +
        '<label>Data<input type="date" id="med-date" max="' + hoje + '" value="' + hoje + '"></label>' +
        '<div class="form-grade">' +
            MEDIDAS_CAMPOS.map(function(c) {
                return '<label>' + c.nome + ' (' + c.un + ')<input type="text" inputmode="decimal" id="med-' + c.key + '"></label>';
            }).join('') +
        '</div>' +
        '<button class="btn-salvar" style="width:100%" onclick="registrarMedidas()">💾 Salvar medidas</button>' +
        '<div class="med-chips">' +
            MEDIDAS_CAMPOS.map(function(c) {
                return '<button class="med-chip' + (c.key === _medidaAtiva ? ' ativo' : '') + '" onclick="_medidasMostrar(\'' + c.key + '\')">' + c.nome + '</button>';
            }).join('') +
        '</div>' +
        '<div id="med-grafico">' + _medidasGraficoHTML(lista) + '</div>' +
        _medidasTabelaHTML(lista) +
        '<div class="modal-footer"><button class="btn-fechar" onclick="document.getElementById(\'modal-medidas\').remove()">Fechar</button></div>';
}

function _medidasMostrar(key) {
    _medidaAtiva = key;
    document.querySelectorAll('.med-chip').forEach(function(b, i) {
        b.classList.toggle('ativo', MEDIDAS_CAMPOS[i].key === key);
    });
    document.getElementById('med-grafico').innerHTML = _medidasGraficoHTML(carregarMedidas());
}

function registrarMedidas() {
    var data = document.getElementById('med-date').value;
    if (!data || data > dataLocalISO()) return mostrarNotificacao('⚠️ Escolha uma data até hoje', 'warning');

    var novo = {};
    for (var i = 0; i < MEDIDAS_CAMPOS.length; i++) {
        var c = MEDIDAS_CAMPOS[i];
        var texto = document.getElementById('med-' + c.key).value.trim();
        if (!texto) continue;
        var v = Number(texto.replace(',', '.'));
        if (!(v > 0 && v <= c.max)) return mostrarNotificacao('⚠️ Confira o valor de ' + c.nome, 'warning');
        novo[c.key] = v;
    }
    if (Object.keys(novo).length === 0) return mostrarNotificacao('⚠️ Preencha ao menos uma medida', 'warning');

    var lista = carregarMedidas();
    var doDia = lista.find(function(m) { return m.date === data; });
    if (doDia) Object.assign(doDia, novo); // completa o registro do dia
    else lista.push(Object.assign({ date: data }, novo));
    salvarMedidas(lista);
    if (!novo[_medidaAtiva]) _medidaAtiva = Object.keys(novo)[0];
    _medidasRender();
    mostrarNotificacao('✅ Medidas salvas!');
}

function excluirMedida(data) {
    if (!confirm('Excluir as medidas de ' + histFormatDateBR(data) + '?')) return;
    salvarMedidas(carregarMedidas().filter(function(m) { return m.date !== data; }));
    _medidasRender();
}

function _medidasTabelaHTML(lista) {
    if (lista.length === 0) return '';
    return '<div class="med-lista">' + lista.slice().reverse().map(function(m) {
        var valores = MEDIDAS_CAMPOS.filter(function(c) { return m[c.key]; }).map(function(c) {
            return esc(c.nome) + ' <strong>' + _medidaFormatar(Number(m[c.key]), c) + '</strong>';
        }).join(' · ');
        return '<div class="med-item"><div><span class="med-data">' + esc(histFormatDateBR(m.date)) + '</span>' + valores + '</div>' +
            '<button class="btn-remove" aria-label="Excluir" onclick="excluirMedida(' + jsArg(m.date) + ')">×</button></div>';
    }).join('') + '</div>';
}

/** Linha no tempo. Toque em um ponto para ver o valor; todos estão na lista abaixo. */
function _medidasGraficoHTML(lista) {
    var campo  = MEDIDAS_CAMPOS.find(function(c) { return c.key === _medidaAtiva; });
    var pontos = lista.filter(function(m) { return Number(m[campo.key]) > 0; }).map(function(m) {
        return { data: m.date, t: new Date(m.date + 'T12:00:00').getTime(), v: Number(m[campo.key]) };
    });
    if (pontos.length === 0) return '<p class="evol-empty">Nenhum registro de ' + campo.nome.toLowerCase() + ' ainda.</p>';

    var ultimo = pontos[pontos.length - 1], primeiro = pontos[0];
    var dif = ultimo.v - primeiro.v;
    var resumo = '<div class="med-resumo" id="med-resumo"><strong>' + _medidaFormatar(ultimo.v, campo) + '</strong><span>' +
        (pontos.length > 1
            ? (dif > 0 ? '+' : dif < 0 ? '−' : '') + _medidaFormatar(Math.abs(dif), campo) + ' desde ' + histFormatDateBR(primeiro.data)
            : 'em ' + histFormatDateBR(ultimo.data) + '. O gráfico aparece no segundo registro.') +
        '</span></div>';
    if (pontos.length === 1) return resumo;

    var W = 320, H = 150, L = 38, R = 12, T = 12, B = 24;
    var vs  = pontos.map(function(p) { return p.v; });
    var min = Math.min.apply(null, vs), max = Math.max.apply(null, vs);
    var folga = Math.max((max - min) * 0.15, 0.5);
    min -= folga; max += folga;
    var x = function(p) { return L + (p.t - primeiro.t) / (ultimo.t - primeiro.t) * (W - L - R); };
    var y = function(v) { return T + (max - v) / (max - min) * (H - T - B); };

    var grade = [min + folga, (min + max) / 2, max - folga].map(function(v) {
        return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="med-grade"/>' +
            '<text x="' + (L - 6) + '" y="' + (y(v) + 3) + '" text-anchor="end">' + v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '</text>';
    }).join('');
    var data = function(p) { return histFormatDateBR(p.data).slice(0, 5); };

    return resumo + '<svg class="med-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + campo.nome + ' ao longo do tempo">' +
        grade +
        '<polyline class="med-linha" points="' + pontos.map(function(p) { return x(p) + ',' + y(p.v); }).join(' ') + '"/>' +
        pontos.map(function(p) {
            return '<g onclick="_medidasPonto(' + jsArg(_medidaFormatar(p.v, campo)) + ',' + jsArg('em ' + histFormatDateBR(p.data)) + ')">' +
                '<circle class="med-alvo" cx="' + x(p) + '" cy="' + y(p.v) + '" r="12"/>' +
                '<circle class="med-ponto" cx="' + x(p) + '" cy="' + y(p.v) + '" r="4"/></g>';
        }).join('') +
        '<text x="' + L + '" y="' + (H - 6) + '">' + data(primeiro) + '</text>' +
        '<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + data(ultimo) + '</text>' +
    '</svg>';
}

function _medidasPonto(valor, quando) {
    var el = document.getElementById('med-resumo');
    el.firstChild.textContent = valor;
    el.lastChild.textContent  = quando;
}
