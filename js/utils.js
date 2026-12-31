// =============================================
//  UTILITÁRIOS GLOBAIS + ESTADO DA APLICAÇÃO
//  Carregado PRIMEIRO de todos os módulos JS
//  Dependências: nenhuma
// =============================================

// --- Estado da navegação (acessível por todos os módulos) ---
let tipoAtualIndex    = 0;       // índice do tipo de treino selecionado
let modalTreinoAberto = null;    // { tipoIndex, treinoIndex } | null

// --- Estado de substituições da sessão atual ---
// Mapa: exercicioIdx (number) → { originalExercicio, substituto (objeto lib), reason (string), permanent (bool) }
var _sessionSubstitutions = {};

// =============================================
//  UTILITÁRIOS DE SEGURANÇA
// =============================================
function esc(str) {
    // Escapa texto para inserção segura em HTML (previne XSS)
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Serializa um valor como argumento JS para uso em onclick="fn(...)".
// esc() sozinho não basta: &#39; volta a ser aspas antes de o JS ser executado.
function jsArg(valor) {
    return esc(JSON.stringify(valor === undefined ? null : valor));
}

// Data no fuso local como "yyyy-mm-dd".
// toISOString() usa UTC: no Brasil, treinos após 21h cairiam no dia seguinte.
function dataLocalISO(data) {
    const d = data || new Date();
    return d.getFullYear() + '-' +
           String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
}

function gerarId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

// Extrai o nome de um exercício que pode ser string ou objeto de biblioteca
function exNome(ex) {
    return (typeof ex === 'object' && ex !== null && ex.nome) ? ex.nome : String(ex || '');
}

function mostrarNotificacao(mensagem, tipo = 'success') {
    // Remove notificação existente para não acumular
    const existente = document.querySelector('.notification');
    if (existente) existente.remove();

    const notif = document.createElement('div');
    notif.className = `notification ${tipo}`;
    notif.textContent = mensagem;
    document.body.appendChild(notif);

    setTimeout(() => {
        if (document.body.contains(notif)) notif.remove();
    }, 3000);
}
