// =============================================
//  BIOIMPEDÂNCIA (exame InBody270S)
//  Lê os valores da imagem do exame no próprio aparelho: a imagem não é
//  enviada nem guardada. O usuário confere os números antes de salvar.
//  Os valores entram em marceloMedidas, junto com peso e medidas.
//  O leitor de números (js/ocr, Tesseract) só é baixado no primeiro uso.
//  Dependências: utils.js, medidas.js, historico-detalhado.js
// =============================================

// Posições no modelo da folha: x a partir da borda esquerda, y a partir da linha
// vermelha de cima. As duas linhas vermelhas servem de régua para qualquer resolução.
var BIO_LARGURA = 691;  // comprimento da linha vermelha de baixo
var BIO_ALTURA  = 877;  // distância entre as duas linhas
var BIO_AREAS = {       // [x1, y1, x2, y2]
    data:         [324, 20, 421, 36],
    altura:       [154, 20, 175.5, 36],
    agua:         [304, 83, 350, 99],
    proteina:     [304, 105, 350, 121],
    minerais:     [304, 127, 350, 143],
    massaGordura: [304, 149, 350, 165],
    peso:         [304, 170, 350, 186],
    pontuacao:    [505, 90, 548.5, 115],
    angulo:       [535, 167, 572.5, 182],
    rcq:          [465, 328, 510, 346],
    visceral:     [502, 376, 530, 394],
    massaLivre:   [541, 412, 571.5, 428],
    tmb:          [541, 428, 571.5, 443],
    magraBE:      [47, 520, 108, 534],
    magraBD:      [143, 520, 204, 534],
    magraTronco:  [94, 571, 154, 585],
    magraPE:      [47, 622, 108, 636],
    magraPD:      [143, 622, 204, 636]
};
// Músculo e % de gordura ficam ao lado de uma barra: [y do meio da barra, y1, y2 do número]
var BIO_BARRAS = { musculo: [296, 292, 306.5], gordura: [442, 437.5, 451.5] };
var BIO_HIST_COLUNAS = [131, 171, 210.5, 250.5, 290.5, 330, 370, 410];
var BIO_HIST_LINHAS  = { peso: [752, 780.5], musculo: [785, 813.5], gordura: [818, 846.5] };
var BIO_HIST_DATA    = [850, 858];

var _bioLeitura = null; // { hist: [...] } em conferência

// ─── Leitura da imagem ───────────────────────────────────────────────────────
function escolherBioimpedancia() {
    document.getElementById('inputBioimpedancia').click();
}

async function processarBioimpedancia(event) {
    var arquivo = event.target.files[0];
    if (!arquivo) return;
    event.target.value = '';
    var modal = document.getElementById('medidas-conteudo');
    modal.innerHTML = '<div class="modal-header"><h2>🧬 Lendo o exame…</h2>' +
        '<p id="bio-status">No primeiro uso, o leitor é baixado (cerca de 7 MB).</p></div>' +
        '<progress class="bio-progresso" id="bio-progresso" max="1" value="0"></progress>';
    var andamento = function(v) {
        var barra = document.getElementById('bio-progresso');
        if (barra) barra.value = v;
    };
    var lido, aviso = '';
    try {
        lido = await _bioLerImagem(arquivo, andamento);
    } catch (e) {
        console.error('[bioimpedancia]', e);
        lido  = { valores: {}, duvidas: {}, hist: [] };
        aviso = e.bio || 'Não consegui abrir o leitor. Verifique a internet e tente de novo, ou preencha os valores abaixo.';
    }
    if (!document.body.contains(modal)) return; // fechou enquanto lia
    var doNome = _bioDataDoNome(arquivo.name); // mais confiável que a leitura
    if (doNome) { lido.data = doNome; lido.duvidas.data = false; }
    _bioConferir(lido, aviso);
}

function _bioErro(texto) {
    var e = new Error(texto);
    e.bio = texto;
    return e;
}

function _bioCarregarLeitor() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise(function(ok, falha) {
        var s = document.createElement('script');
        s.src = 'js/ocr/tesseract.min.js';
        s.onload = ok;
        s.onerror = function() { s.remove(); falha(new Error('leitor não carregou')); };
        document.head.appendChild(s);
    });
}

async function _bioLerImagem(arquivo, andamento) {
    var img;
    try { img = await createImageBitmap(arquivo); }
    catch (e) { throw _bioErro('Este arquivo não é uma imagem que o app consiga abrir. Use o JPG do exame ou um print dele.'); }
    var escala = Math.min(1, 1650 / img.width, 5000 / img.height);
    var tela = document.createElement('canvas');
    tela.width  = Math.round(img.width * escala);
    tela.height = Math.round(img.height * escala);
    var ctx = tela.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    img.close();

    var regua = _bioAcharRegua(ctx.getImageData(0, 0, tela.width, tela.height));
    if (!regua) throw _bioErro('Não reconheci a folha do InBody270S nesta imagem. Use o arquivo do exame ou um print com a folha inteira, sem inclinação, ou preencha os valores abaixo.');

    await _bioCarregarLeitor();
    var base = new URL('js/ocr/', document.baseURI).href;
    var leitor = await Tesseract.createWorker('eng', 1, {
        workerPath: base + 'worker.min.js',
        corePath:   base + 'tesseract-core-simd-lstm.wasm.js',
        langPath:   base.replace(/\/$/, ''),
        workerBlobURL: false,
        cacheMethod: 'none' // o service worker já guarda os arquivos
    });
    try {
        await leitor.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789,.:kg' });
        var total = Object.keys(BIO_AREAS).length + Object.keys(BIO_BARRAS).length + BIO_HIST_COLUNAS.length * 4, feitos = 0;
        // Lê cada área em três tamanhos e fica com o valor que mais se repete.
        // Se algum discordar, o campo vai para conferência.
        var ler = async function(area, ampliar, interpretar, limpar) {
            andamento(++feitos / total);
            var lidos = [];
            for (var fator of [1, 1.5, 1.25]) {
                var recorte = area && _bioRecortar(tela, regua, area, ampliar * fator, limpar);
                var v = recorte ? interpretar((await leitor.recognize(recorte)).data.text) : null;
                if (v) lidos.push(v);
            }
            var repetido = lidos.find(function(v, i) { return lidos.indexOf(v) !== i; });
            return {
                v: repetido || lidos[0] || null,
                certo: lidos.length === 3 && lidos.every(function(v) { return v === lidos[0]; })
            };
        };

        var valores = {}, duvidas = {}, data = null, altura = null;
        for (var chave in BIO_AREAS) {
            var interpretar = chave === 'data' ? _bioData : chave === 'altura' ? _bioAltura : _bioNumero.bind(null, chave);
            var r = await ler(BIO_AREAS[chave], 4, interpretar);
            if (chave === 'data') { data = r.v; if (!r.certo) duvidas.data = true; }
            else if (chave === 'altura') altura = r.certo ? r.v : null;
            else if (r.v) { valores[chave] = r.v; if (!r.certo) duvidas[chave] = true; }
        }

        for (var barra in BIO_BARRAS) {
            var rb = await ler(_bioAreaDaBarra(tela, regua, BIO_BARRAS[barra]), 4, _bioNumero.bind(null, barra));
            if (rb.v) { valores[barra] = rb.v; if (!rb.certo) duvidas[barra] = true; }
        }

        var hist = [];
        for (var i = 0; i < BIO_HIST_COLUNAS.length; i++) {
            var x = BIO_HIST_COLUNAS[i], coluna = { duvidas: {} }, tem = false;
            for (var campo in BIO_HIST_LINHAS) {
                var h = await ler(_bioAreaDoPonto(tela, regua, x, BIO_HIST_LINHAS[campo]), 4, _bioNumero.bind(null, campo), true);
                coluna[campo] = h.v;
                if (!h.certo) coluna.duvidas[campo] = true;
                if (h.v) tem = true;
            }
            var dh = await ler([x - 19, BIO_HIST_DATA[0], x + 19, BIO_HIST_DATA[1]], 8, _bioData);
            coluna.date = dh.certo ? dh.v : null; // data errada criaria um exame que não existiu
            if (tem) hist.push(coluna);
        }
        return _bioMontar({ data: data, altura: altura, valores: valores, duvidas: duvidas }, hist);
    } finally {
        leitor.terminate();
    }
}

/** Acha as duas linhas vermelhas da folha. Devolve { x, y, sx, sy } ou null. */
function _bioAcharRegua(imagem) {
    var W = imagem.width, H = imagem.height, d = imagem.data, linhas = [];
    for (var y = 0; y < H; y++) {
        var melhor = 0, fim = 0, atual = 0, falhas = 0;
        for (var x = 0; x < W; x++) {
            var p = (y * W + x) * 4;
            if (d[p] > d[p + 1] + 45 && d[p] > d[p + 2] + 45) {
                atual += falhas + 1; falhas = 0;
                if (atual > melhor) { melhor = atual; fim = x; }
            } else if (atual && ++falhas > 3) { atual = 0; falhas = 0; }
        }
        if (melhor < W * 0.2) continue;
        var ultima = linhas[linhas.length - 1];
        if (ultima && y - ultima.y2 <= 2) {
            ultima.y2 = y;
            if (melhor > ultima.larg) { ultima.larg = melhor; ultima.x = fim - melhor + 1; }
        } else linhas.push({ y1: y, y2: y, larg: melhor, x: fim - melhor + 1 });
    }
    for (var b = linhas.length - 1; b > 0; b--) {
        for (var a = 0; a < b; a++) {
            var cima = linhas[a], baixo = linhas[b];
            var dist = (baixo.y1 + baixo.y2 - cima.y1 - cima.y2) / 2;
            var sx = baixo.larg / BIO_LARGURA, sy = dist / BIO_ALTURA;
            if (Math.abs(sy / sx - 1) < 0.03 && Math.abs(cima.larg / baixo.larg - 0.62) < 0.04) {
                return { x: baixo.x, y: (cima.y1 + cima.y2) / 2, sx: sx, sy: sy };
            }
        }
    }
    return null;
}

/** O número vem logo depois do fim da barra. Devolve a área dele, ou null. */
function _bioAreaDaBarra(tela, r, faixa) {
    var x0 = Math.round(r.x + 114 * r.sx), w = Math.round(300 * r.sx);
    var d = tela.getContext('2d').getImageData(x0, Math.round(r.y + faixa[0] * r.sy), w, 1).data;
    var fim = -1;
    for (var x = 0; x < w && (fim < 0 ? x < 4 * r.sx : x - fim < 4 * r.sx); x++) { // salta as divisões da barra
        if (d[x * 4] < 190) fim = x;
    }
    if (fim < 0) return null;
    var x1 = 114 + fim / r.sx + 2;
    return [x1, faixa[1], x1 + 30, faixa[2]];
}

/** No histórico, o número fica logo acima do ponto do gráfico. Devolve a área dele, ou null. */
function _bioAreaDoPonto(tela, r, x, faixa) {
    var w = Math.max(1, Math.round(3 * r.sx)), y0 = Math.round(r.y + faixa[0] * r.sy), h = Math.round((faixa[1] - faixa[0]) * r.sy);
    var d = tela.getContext('2d').getImageData(Math.round(r.x + (x - 1.5) * r.sx), y0, w, h).data;
    var seguidas = 0, melhor = 0, fim = 0;
    for (var y = 0; y < h; y++) {
        var soma = 0;
        for (var i = y * w * 4; i < (y + 1) * w * 4; i += 4) soma += d[i];
        seguidas = soma / w < 100 ? seguidas + 1 : 0;
        if (seguidas > melhor) { melhor = seguidas; fim = y; }
    }
    if (melhor < 2.5 * r.sy) return null;
    var ponto = (y0 + fim - melhor / 2 + 0.5 - r.y) / r.sy;
    return [x - 17, ponto - 14.5, x + 17, ponto - 2.8];
}

/** Recorta e amplia uma área. limpar = apaga pedaços da linha do gráfico. null se vazia. */
function _bioRecortar(tela, r, area, ampliar, limpar) {
    var margem = 12;
    var w = Math.round((area[2] - area[0]) * ampliar), h = Math.round((area[3] - area[1]) * ampliar);
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tela, r.x + area[0] * r.sx, r.y + area[1] * r.sy, (area[2] - area[0]) * r.sx, (area[3] - area[1]) * r.sy, 0, 0, w, h);
    var img = ctx.getImageData(0, 0, w, h), d = img.data;
    if (limpar) _bioLimparGrafico(img);
    // Estica o contraste: o fundo da folha pode ser cinza e as letras pequenas saem claras
    var tons = [], i;
    for (i = 0; i < d.length; i += 4) tons.push((d[i] + d[i + 1] + d[i + 2]) / 3);
    var ordem = tons.slice().sort(function(a, b) { return a - b; });
    var preto = ordem[Math.floor(ordem.length * 0.02)], branco = ordem[Math.floor(ordem.length * 0.6)];
    if (branco - preto < 60) return null; // sem texto
    for (i = 0; i < tons.length; i++) {
        var v = Math.max(0, Math.min(255, (tons[i] - preto) / (branco - preto) * 255));
        d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
    var saida = document.createElement('canvas');
    saida.width = w + margem * 2; saida.height = h + margem * 2;
    var s = saida.getContext('2d');
    s.fillStyle = '#fff';
    s.fillRect(0, 0, saida.width, saida.height);
    s.drawImage(c, margem, margem);
    return saida;
}

/** Apaga as manchas que tocam a borda do recorte: são a linha do gráfico, não números. */
function _bioLimparGrafico(img) {
    var w = img.width, h = img.height, d = img.data, visto = new Uint8Array(w * h);
    var escuro = function(p) { return d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2] < 480; };
    for (var ini = 0; ini < w * h; ini++) {
        if (visto[ini] || !escuro(ini)) continue;
        var pilha = [ini], grupo = [], x1 = w, x2 = 0, y2 = 0;
        visto[ini] = 1;
        while (pilha.length) {
            var p = pilha.pop(), x = p % w, y = (p - x) / w;
            grupo.push(p);
            x1 = Math.min(x1, x); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
            [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w].forEach(function(q) {
                if (q >= 0 && q < w * h && !visto[q] && escuro(q)) { visto[q] = 1; pilha.push(q); }
            });
        }
        if (x1 > 0 && x2 < w - 1 && y2 < h - 1) continue;
        grupo.forEach(function(p) {
            var x = p % w, y = (p - x) / w;
            for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
                if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
                var q = ((y + dy) * w + x + dx) * 4;
                d[q] = d[q + 1] = d[q + 2] = 255;
            }
        });
    }
}

// ─── Interpretação dos textos ────────────────────────────────────────────────
function _bioCampo(key) {
    return MEDIDAS_TODAS.find(function(c) { return c.key === key; });
}

/** A folha tem casas decimais fixas: dá para recuperar o valor mesmo sem a vírgula. */
function _bioNumero(key, texto) {
    var campo = _bioCampo(key);
    var digitos = texto.split('k')[0].replace(/\D/g, '');
    var v = Number(digitos) / Math.pow(10, campo.dec);
    return digitos && v > 0 && v <= campo.max ? v : null;
}

/** "180cm" → 1.8; null se não for uma altura possível. */
function _bioAltura(texto) {
    var m = Number(texto.replace(/\D/g, '').slice(0, 3)) / 100;
    return m > 1 && m < 2.3 ? m : null;
}

/** "15.06.2026. 09:41" ou "15.06.26." → "2026-06-15"; null se não for uma data possível. */
function _bioData(texto) {
    var n = texto.replace(/\D/g, '');
    var ano = n.length >= 8 ? n.slice(4, 8) : n.length === 6 ? '20' + n.slice(4) : '';
    return _bioDataValida(ano, n.slice(2, 4), n.slice(0, 2));
}

function _bioDataValida(ano, mes, dia) {
    var iso = ano + '-' + mes + '-' + dia;
    var d = new Date(iso + 'T12:00:00');
    return /^20\d\d-\d\d-\d\d$/.test(iso) && !isNaN(d) && dataLocalISO(d) === iso && iso <= dataLocalISO() ? iso : null;
}

/** O InBody nomeia o arquivo como ID_AAAAMMDDHHMMSS_InBody… */
function _bioDataDoNome(nome) {
    var m = /(?:^|\D)(20\d\d)(\d\d)(\d\d)\d{6}(?:\D|$)/.exec(nome || '');
    return m ? _bioDataValida(m[1], m[2], m[3]) : null;
}

function _bioMontar(lido, hist) {
    var v = lido.valores, d = lido.duvidas, data = lido.data;

    // A última coluna do histórico é o próprio exame: confirma músculo e % de gordura
    var atual = hist[hist.length - 1];
    if (atual && (atual.peso === v.peso || (data && atual.date === data))) {
        ['musculo', 'gordura'].forEach(function(k) {
            if (!atual[k]) return;
            if (!v[k]) { v[k] = atual[k]; d[k] = atual.duvidas[k]; }
            else if (v[k] === atual[k]) d[k] = false;
            else {
                d[k] = true;
                // Entre dois valores para a % de gordura, vale o que bate com o peso
                var conta = v.massaGordura / v.peso * 100;
                if (k === 'gordura' && Math.abs(atual[k] - conta) < Math.abs(v[k] - conta)) v[k] = atual[k];
            }
        });
        if (!data) data = atual.date;
        hist = hist.slice(0, -1);
    }
    // O IMC muda de lugar na folha: sai do peso e da altura
    if (lido.altura && v.peso) v.imc = Math.round(v.peso / (lido.altura * lido.altura) * 10) / 10;

    // Contas que a folha precisa fechar
    Object.assign(d, _bioDuvidas(v));

    // As datas do histórico vão em ordem: a que quebrar a ordem foi mal lida
    var anterior = '';
    hist.forEach(function(h) {
        if (h.date && (h.date <= anterior || (data && h.date >= data))) h.date = null;
        if (h.date) anterior = h.date;
    });
    return { data: data, valores: v, duvidas: d, hist: hist };
}

/** Contas que a folha precisa fechar. Devolve { campo: true } para o que conferir. */
function _bioDuvidas(v) {
    var d = {};
    var marcar = function() { [].forEach.call(arguments, function(k) { d[k] = true; }); };
    var difere = function(a, b, tol) { return a > 0 && b > 0 && Math.abs(a - b) > tol; };
    if (difere(v.massaGordura / v.peso * 100, v.gordura, 0.25)) marcar('peso', 'massaGordura', 'gordura');
    if (difere(v.massaLivre + v.massaGordura, v.peso, 0.21)) marcar('massaLivre');
    if (difere(v.agua + v.proteina + v.minerais + v.massaGordura, v.peso, 0.25)) marcar('agua', 'proteina', 'minerais');
    if (v.musculo > v.massaLivre * 0.65 || v.musculo < v.massaLivre * 0.45) marcar('musculo');
    return d;
}

// ─── Conferência ─────────────────────────────────────────────────────────────
function _bioTexto(v, campo) {
    return v ? v.toLocaleString('pt-BR', { minimumFractionDigits: campo.dec, maximumFractionDigits: campo.dec, useGrouping: false }) : '';
}

function _bioConferir(lido, aviso) {
    _bioLeitura = lido;
    var duvidas = lido.duvidas, leu = Object.keys(lido.valores).length > 0;
    var campoHTML = function(c) {
        var v = lido.valores[c.key];
        return '<label' + (leu && (!v || duvidas[c.key]) ? ' class="bio-duvida"' : '') + '>' + c.nome + (c.un ? ' (' + c.un + ')' : '') +
            '<input type="text" inputmode="decimal" id="bio-' + c.key + '" value="' + _bioTexto(v, c) + '"></label>';
    };
    var histHTML = !lido.hist.length ? '' :
        '<h3 class="bio-titulo">Exames anteriores na folha</h3>' +
        '<p class="bio-nota">Só são guardadas as linhas com data; complete as que faltam. O que você já tem salvo não muda.</p>' +
        '<div class="bio-hist"><span>Data</span><span>Peso</span><span>Músculo</span><span>Gord. %</span>' +
        lido.hist.map(function(h, i) {
            return '<input type="date" aria-label="Data" id="bioh-date-' + i + '" max="' + dataLocalISO() + '" value="' + (h.date || '') + '"' + (h.date ? '' : ' class="bio-falta"') + '>' +
                ['peso', 'musculo', 'gordura'].map(function(k) {
                    return '<input type="text" inputmode="decimal" aria-label="' + _bioCampo(k).nome + '" id="bioh-' + k + '-' + i + '" value="' + _bioTexto(h[k], _bioCampo(k)) + '"' + (h[k] && !h.duvidas[k] ? '' : ' class="bio-falta"') + '>';
                }).join('');
        }).join('') + '</div>';

    var conteudo = document.getElementById('medidas-conteudo');
    conteudo.innerHTML =
        '<div class="modal-header"><h2>🧬 Confira o exame</h2><p>' +
            (leu ? 'Compare com a folha. Em amarelo, o que merece atenção.' : 'Preencha os valores da folha.') + '</p></div>' +
        (aviso ? '<p class="bio-aviso">' + esc(aviso) + '</p>' : '') +
        '<label' + (leu && (!lido.data || duvidas.data) ? ' class="bio-duvida"' : '') + '>Data do exame<input type="date" id="bio-date" max="' + dataLocalISO() + '" value="' + (lido.data || '') + '"></label>' +
        '<div class="form-grade">' + BIO_FORM.map(function(k) { return campoHTML(_bioCampo(k)); }).join('') + '</div>' +
        histHTML +
        '<button class="btn-salvar" style="width:100%;margin-top:14px" onclick="salvarBioimpedancia()">💾 Salvar exame</button>' +
        '<div class="modal-footer"><button class="btn-fechar" onclick="_medidasRender()">Cancelar</button></div>';
    conteudo.scrollTop = 0;
}

/** Lê um campo da tela: número, null se vazio, ou lança o nome do campo inválido. */
function _bioLerCampo(id, key) {
    var c = _bioCampo(key), texto = document.getElementById(id).value.trim();
    if (!texto) return null;
    var v = Number(texto.replace(',', '.'));
    if (!(v > 0 && v <= c.max)) throw _bioErro('Confira o valor de ' + c.nome);
    return v;
}

function salvarBioimpedancia() {
    var hoje = dataLocalISO(), data = document.getElementById('bio-date').value;
    if (!data || data > hoje) return mostrarNotificacao('⚠️ Informe a data do exame', 'warning');
    var exame = {}, anteriores = [];
    try {
        BIO_FORM.forEach(function(k) {
            var v = _bioLerCampo('bio-' + k, k);
            if (v) exame[k] = v;
        });
        _bioLeitura.hist.forEach(function(_, i) {
            var h = { date: document.getElementById('bioh-date-' + i).value };
            if (!h.date) return;
            if (h.date > hoje) throw _bioErro('Confira as datas dos exames anteriores');
            ['peso', 'musculo', 'gordura'].forEach(function(k) {
                var v = _bioLerCampo('bioh-' + k + '-' + i, k);
                if (v) h[k] = v;
            });
            if (Object.keys(h).length > 1) anteriores.push(h);
        });
    } catch (e) {
        if (!e.bio) throw e;
        return mostrarNotificacao('⚠️ ' + e.bio, 'warning');
    }
    if (!Object.keys(exame).length) return mostrarNotificacao('⚠️ Preencha ao menos um valor', 'warning');

    var lista = carregarMedidas();
    var doDia = lista.find(function(m) { return m.date === data; });
    if (doDia) Object.assign(doDia, exame);
    else lista.push(Object.assign({ date: data }, exame));
    salvarMedidas(medidasJuntar(lista, anteriores));
    _bioLeitura = null;
    _medidaAtiva = exame.musculo ? 'musculo' : Object.keys(exame)[0];
    _medidasRender();
    document.querySelector('.med-chip.ativo').scrollIntoView({ inline: 'center' });
    mostrarNotificacao('✅ Exame salvo!');
}

// ─── Comparação entre os dois últimos exames ─────────────────────────────────
function bioComparacaoHTML(lista) {
    var exames = lista.filter(function(m) { return m.musculo; });
    if (exames.length < 2) return '';
    var b = exames[exames.length - 1], a = exames[exames.length - 2];
    var linhas = BIO_FORM.map(_bioCampo).filter(function(c) { return a[c.key] && b[c.key]; }).map(function(c) {
        var dif = Math.round((b[c.key] - a[c.key]) * 100) / 100;
        return '<tr><td>' + c.nome + (c.un ? ' (' + c.un + ')' : '') + '</td><td>' + _bioTexto(Number(a[c.key]), c) + '</td><td>' + _bioTexto(Number(b[c.key]), c) +
            '</td><td>' + (dif ? (dif > 0 ? '+' : '−') + _bioTexto(Math.abs(dif), c) : '=') + '</td></tr>';
    }).join('');
    var dia = function(m) { return esc(histFormatDateBR(m.date)).replace(/\/20(\d\d)$/, '/$1'); };
    return '<h3 class="bio-titulo">Último exame e o anterior</h3><table class="bio-tabela"><thead><tr><th></th><th>' + dia(a) + '</th><th>' + dia(b) + '</th><th>Mudança</th></tr></thead><tbody>' + linhas + '</tbody></table>';
}
