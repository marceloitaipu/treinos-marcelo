// =============================================
//  BIBLIOTECA DE EXERCÍCIOS
//  CRUD de exercícios organizados por grupo muscular.
//  Storage key: marceloBibliotecaExercicios
//  Dependências: utils.js, data.js, storage.js
// =============================================

var BLIB_KEY = 'marceloBibliotecaExercicios';

var GRUPOS_MUSCULARES = [
    'Peito', 'Costas', 'Pernas', 'Ombros', 'Bíceps', 'Tríceps',
    'Abdômen', 'Panturrilha', 'Glúteos', 'Posterior de coxa', 'Lombar', 'Cardio'
];

var EQUIPAMENTOS_BLIB = [
    'Barra', 'Halteres', 'Máquina', 'Cabo', 'Peso corporal',
    'Elástico', 'Kettlebell', 'Esteira', 'Outro'
];

var TIPOS_EXERCICIO = ['Composto', 'Isolamento', 'Isométrico', 'Cardio'];

// ---- Estado do módulo ----
var _bibFiltroGrupo = '';
var _bibTermoBusca  = '';
var _bibModoAdd     = false;
var _bibModoSubst   = null;   // { exercicioIdx, tipoIndex, treinoIndex, onSelect } | null

// =============================================
//  CATÁLOGO PADRÃO
// =============================================
var BLIB_PADRAO = [
    // Peito
    { id: 'ex_supino_reto',       name: 'Supino reto',                    muscleGroup: 'Peito',             secondaryMuscles: ['Tríceps', 'Ombros'],           equipment: 'Barra',        type: 'Composto',   movementPattern: 'Empurrada horizontal', defaultSets: 4, defaultReps: '8-12',    defaultRestSeconds: 90,  notes: 'Manter escápulas retraídas e pés no chão.',                                  alternatives: [] },
    { id: 'ex_supino_inclinado',  name: 'Supino inclinado',               muscleGroup: 'Peito',             secondaryMuscles: ['Tríceps', 'Ombros'],           equipment: 'Halteres',     type: 'Composto',   movementPattern: 'Empurrada horizontal', defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Banco em 30-45°.',                                                           alternatives: [] },
    { id: 'ex_supino_declinado',  name: 'Supino declinado',               muscleGroup: 'Peito',             secondaryMuscles: ['Tríceps'],                     equipment: 'Halteres',     type: 'Composto',   movementPattern: 'Empurrada horizontal', defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Ativa a parte inferior do peitoral.',                                        alternatives: [] },
    { id: 'ex_voador',            name: 'Voador (peck deck)',              muscleGroup: 'Peito',             secondaryMuscles: [],                              equipment: 'Máquina',      type: 'Isolamento', movementPattern: 'Adução horizontal',    defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Movimento controlado na fase excêntrica.',                                   alternatives: [] },
    { id: 'ex_crossover',         name: 'Crossover no cabo',              muscleGroup: 'Peito',             secondaryMuscles: [],                              equipment: 'Cabo',         type: 'Isolamento', movementPattern: 'Adução horizontal',    defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Cruzar os braços na frente para contração máxima.',                          alternatives: [] },
    // Costas — puxadas verticais
    { id: 'ex_puxada_pronada',    name: 'Puxada alta pronada',            muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps', 'Posterior de ombro'], equipment: 'Máquina',     type: 'Composto',   movementPattern: 'Puxada vertical',      defaultSets: 4, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Pegar a barra mais larga que os ombros.',                                    alternatives: ['puxada_alta_neutra', 'ex_puxada_supinada', 'barra_fixa_pronada', 'barra_fixa_neutra', 'pull_down_maquina', 'puxada_articulada', 'pullover_polia', 'remada_baixa_neutra', 'remada_maquina'] },
    { id: 'ex_puxada_supinada',   name: 'Puxada alta supinada',           muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps'],                      equipment: 'Máquina',      type: 'Composto',   movementPattern: 'Puxada vertical',      defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Maior ativação dos bíceps que a pronada.',                                   alternatives: [] },
    { id: 'puxada_alta_neutra',   name: 'Puxada Alta pegada neutra',      muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps', 'Posterior de ombro'], equipment: 'Polia',       type: 'Composto',   movementPattern: 'Puxada vertical',      defaultSets: 3, defaultReps: '8-12',    defaultRestSeconds: 90,  notes: 'Mantém padrão de puxada vertical com pegada confortável.',                   alternatives: [] },
    { id: 'barra_fixa_pronada',   name: 'Barra fixa pronada',             muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps', 'Posterior de ombro'], equipment: 'Peso corporal', type: 'Composto', movementPattern: 'Puxada vertical',      defaultSets: 3, defaultReps: '6-10',    defaultRestSeconds: 120, notes: 'Movimento biomecanicamente parecido, porém mais exigente.',                   alternatives: [] },
    { id: 'barra_fixa_neutra',    name: 'Barra fixa neutra',              muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps'],                      equipment: 'Peso corporal', type: 'Composto', movementPattern: 'Puxada vertical',      defaultSets: 3, defaultReps: '6-10',    defaultRestSeconds: 120, notes: 'Puxada vertical com pegada geralmente mais confortável.',                     alternatives: [] },
    { id: 'pull_down_maquina',    name: 'Pull Down na máquina',           muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps'],                      equipment: 'Máquina',      type: 'Composto',   movementPattern: 'Puxada vertical',      defaultSets: 3, defaultReps: '8-12',    defaultRestSeconds: 90,  notes: 'Alternativa estável e guiada.',                                              alternatives: [] },
    { id: 'puxada_articulada',    name: 'Puxada articulada',              muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps'],                      equipment: 'Máquina',      type: 'Composto',   movementPattern: 'Puxada vertical',      defaultSets: 3, defaultReps: '8-12',    defaultRestSeconds: 90,  notes: 'Boa opção guiada para dorsais.',                                             alternatives: [] },
    { id: 'pullover_polia',       name: 'Pullover na polia',              muscleGroup: 'Costas',            secondaryMuscles: ['Peito', 'Tríceps'],             equipment: 'Polia',        type: 'Isolamento', movementPattern: 'Extensão de ombro',    defaultSets: 3, defaultReps: '10-15',   defaultRestSeconds: 60,  notes: 'Trabalha dorsais, mas não substitui totalmente uma puxada vertical.',         alternatives: [] },
    // Costas — remadas horizontais
    { id: 'remada_baixa_neutra',  name: 'Remada baixa pegada neutra',     muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps', 'Posterior de ombro'], equipment: 'Polia',       type: 'Composto',   movementPattern: 'Remada horizontal',    defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Trabalha costas, mas muda de puxada vertical para remada horizontal.',        alternatives: [] },
    { id: 'remada_maquina',       name: 'Remada máquina',                 muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps', 'Posterior de ombro'], equipment: 'Máquina',     type: 'Composto',   movementPattern: 'Remada horizontal',    defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Boa opção quando a polia está ocupada, mas não é substituição direta.',       alternatives: [] },
    { id: 'ex_remada_curvada',    name: 'Remada curvada',                 muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps', 'Lombar'],             equipment: 'Máquina',      type: 'Composto',   movementPattern: 'Remada horizontal',    defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Manter costas retas, cotovelos próximos ao tronco.',                          alternatives: [] },
    { id: 'ex_remada_baixa',      name: 'Remada baixa no cabo',           muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps'],                      equipment: 'Cabo',         type: 'Composto',   movementPattern: 'Remada horizontal',    defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Reter a posição contraída por 1 segundo.',                                   alternatives: [] },
    { id: 'ex_serrote',           name: 'Serrote com haltere',            muscleGroup: 'Costas',            secondaryMuscles: ['Bíceps'],                      equipment: 'Halteres',     type: 'Composto',   movementPattern: 'Remada horizontal',    defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Apoiar joelho e mão no banco.',                                              alternatives: [] },
    // Pernas
    { id: 'ex_agachamento_livre', name: 'Agachamento livre',              muscleGroup: 'Pernas',            secondaryMuscles: ['Glúteos', 'Posterior de coxa'], equipment: 'Barra',       type: 'Composto',   movementPattern: 'Agachamento',          defaultSets: 4, defaultReps: '8-12',    defaultRestSeconds: 120, notes: 'Joelhos alinhados com os pés, descer até paralelo.',                          alternatives: [] },
    { id: 'ex_leg_press',         name: 'Leg Press 45°',                  muscleGroup: 'Pernas',            secondaryMuscles: ['Glúteos'],                     equipment: 'Máquina',      type: 'Composto',   movementPattern: 'Agachamento',          defaultSets: 4, defaultReps: '10-15',   defaultRestSeconds: 120, notes: 'Não travar joelhos na extensão.',                                             alternatives: [] },
    { id: 'ex_cadeira_extensora', name: 'Cadeira extensora',              muscleGroup: 'Pernas',            secondaryMuscles: [],                              equipment: 'Máquina',      type: 'Isolamento', movementPattern: 'Extensão de joelho',   defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Contrair o quadríceps no topo.',                                             alternatives: [] },
    { id: 'ex_agachamento_hack',  name: 'Agachamento hack',               muscleGroup: 'Pernas',            secondaryMuscles: ['Glúteos'],                     equipment: 'Máquina',      type: 'Composto',   movementPattern: 'Agachamento',          defaultSets: 4, defaultReps: '10-15',   defaultRestSeconds: 90,  notes: 'Regulagem do banco conforme a estatura.',                                     alternatives: [] },
    { id: 'ex_afundo',            name: 'Avanço / Afundo',                muscleGroup: 'Pernas',            secondaryMuscles: ['Glúteos'],                     equipment: 'Halteres',     type: 'Composto',   movementPattern: 'Agachamento unilateral', defaultSets: 3, defaultReps: '12 cada', defaultRestSeconds: 90,  notes: 'Passo longo, joelho traseiro quase no chão.',                                alternatives: [] },
    // Ombros
    { id: 'ex_desenvolvimento',   name: 'Desenvolvimento (máquina)',      muscleGroup: 'Ombros',            secondaryMuscles: ['Tríceps'],                     equipment: 'Máquina',      type: 'Composto',   movementPattern: 'Empurrada vertical',   defaultSets: 4, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Não travar os cotovelos na extensão.',                                       alternatives: [] },
    { id: 'ex_dev_halteres',      name: 'Desenvolvimento com halteres',   muscleGroup: 'Ombros',            secondaryMuscles: ['Tríceps'],                     equipment: 'Halteres',     type: 'Composto',   movementPattern: 'Empurrada vertical',   defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 90,  notes: 'Pode ser feito sentado ou em pé.',                                           alternatives: [] },
    { id: 'ex_elevacao_lateral',  name: 'Elevação lateral',               muscleGroup: 'Ombros',            secondaryMuscles: [],                              equipment: 'Halteres',     type: 'Isolamento', movementPattern: 'Abdução',              defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Subir até altura dos ombros, leve inclinação para frente.',                  alternatives: [] },
    { id: 'ex_elevacao_frontal',  name: 'Elevação frontal',               muscleGroup: 'Ombros',            secondaryMuscles: [],                              equipment: 'Halteres',     type: 'Isolamento', movementPattern: 'Elevação frontal',     defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Alternar braços ou fazer simultâneo.',                                       alternatives: [] },
    { id: 'ex_crucifixo_inv',     name: 'Crucifixo invertido',            muscleGroup: 'Ombros',            secondaryMuscles: ['Costas'],                      equipment: 'Halteres',     type: 'Isolamento', movementPattern: 'Abdução horizontal',   defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Ativa o deltóide posterior. Pode ser na máquina.',                           alternatives: [] },
    { id: 'ex_encolhimento',      name: 'Encolhimento (shrug)',            muscleGroup: 'Ombros',            secondaryMuscles: ['Lombar'],                      equipment: 'Halteres',     type: 'Isolamento', movementPattern: 'Elevação de escápula', defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Segurar contração no topo por 1 segundo.',                                   alternatives: [] },
    // Bíceps
    { id: 'ex_rosca_direta',      name: 'Rosca direta',                   muscleGroup: 'Bíceps',            secondaryMuscles: [],                              equipment: 'Barra',        type: 'Isolamento', movementPattern: 'Flexão de cotovelo',   defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 60,  notes: 'Evitar balançar o tronco.',                                                  alternatives: [] },
    { id: 'ex_rosca_alternada',   name: 'Rosca alternada',                muscleGroup: 'Bíceps',            secondaryMuscles: [],                              equipment: 'Halteres',     type: 'Isolamento', movementPattern: 'Flexão de cotovelo',   defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 60,  notes: 'Supinar o antebraço no topo.',                                               alternatives: [] },
    { id: 'ex_rosca_concentrada', name: 'Rosca concentrada',              muscleGroup: 'Bíceps',            secondaryMuscles: [],                              equipment: 'Halteres',     type: 'Isolamento', movementPattern: 'Flexão de cotovelo',   defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Cotovelo apoiado na coxa.',                                                  alternatives: [] },
    { id: 'ex_rosca_martelo',     name: 'Rosca martelo',                  muscleGroup: 'Bíceps',            secondaryMuscles: ['Antebraços'],                  equipment: 'Halteres',     type: 'Isolamento', movementPattern: 'Flexão de cotovelo',   defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 60,  notes: 'Polegar apontando para cima.',                                               alternatives: [] },
    { id: 'ex_rosca_cabo',        name: 'Rosca no cabo polia baixa',      muscleGroup: 'Bíceps',            secondaryMuscles: [],                              equipment: 'Cabo',         type: 'Isolamento', movementPattern: 'Flexão de cotovelo',   defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Tensão constante durante todo o movimento.',                                 alternatives: [] },
    // Tríceps
    { id: 'ex_triceps_corda',     name: 'Tríceps no cabo (corda)',        muscleGroup: 'Tríceps',           secondaryMuscles: [],                              equipment: 'Cabo',         type: 'Isolamento', movementPattern: 'Extensão de cotovelo', defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Separar as pontas da corda no final.',                                       alternatives: [] },
    { id: 'ex_triceps_testa',     name: 'Tríceps testa (skullcrusher)',   muscleGroup: 'Tríceps',           secondaryMuscles: [],                              equipment: 'Barra',        type: 'Isolamento', movementPattern: 'Extensão de cotovelo', defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 60,  notes: 'Descer controlado, cotovelos fixos.',                                        alternatives: [] },
    { id: 'ex_triceps_frances',   name: 'Tríceps francês',                muscleGroup: 'Tríceps',           secondaryMuscles: [],                              equipment: 'Halteres',     type: 'Isolamento', movementPattern: 'Extensão de cotovelo', defaultSets: 3, defaultReps: '10-12',   defaultRestSeconds: 60,  notes: 'Pode ser feito sentado ou em pé.',                                           alternatives: [] },
    { id: 'ex_triceps_paralela',  name: 'Paralela (tríceps)',             muscleGroup: 'Tríceps',           secondaryMuscles: ['Peito', 'Ombros'],             equipment: 'Peso corporal', type: 'Composto',   movementPattern: 'Extensão de cotovelo', defaultSets: 3, defaultReps: '10-15',   defaultRestSeconds: 90,  notes: 'Tronco levemente inclinado para frente para maior ativação do peitoral.',     alternatives: [] },
    { id: 'ex_triceps_tophead',   name: 'Tríceps polia alta cabeça',     muscleGroup: 'Tríceps',           secondaryMuscles: [],                              equipment: 'Cabo',         type: 'Isolamento', movementPattern: 'Extensão de cotovelo', defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Cotovelos apontando para cima, extensão completa.',                          alternatives: [] },
    // Abdômen
    { id: 'ex_abdominal_crunch',  name: 'Abdominal crunch',              muscleGroup: 'Abdômen',           secondaryMuscles: [],                              equipment: 'Peso corporal', type: 'Isolamento', movementPattern: 'Flexão de tronco',     defaultSets: 3, defaultReps: '20-25',   defaultRestSeconds: 45,  notes: 'Não puxar o pescoço com as mãos.',                                           alternatives: [] },
    { id: 'ex_prancha',           name: 'Prancha abdominal',              muscleGroup: 'Abdômen',           secondaryMuscles: ['Lombar', 'Ombros'],            equipment: 'Peso corporal', type: 'Isométrico', movementPattern: 'Estabilização',        defaultSets: 3, defaultReps: '30-60s',  defaultRestSeconds: 45,  notes: 'Manter quadril neutro, respirar normalmente.',                               alternatives: [] },
    { id: 'ex_abdominal_cabo',    name: 'Abdominal no cabo',              muscleGroup: 'Abdômen',           secondaryMuscles: [],                              equipment: 'Cabo',         type: 'Isolamento', movementPattern: 'Flexão de tronco',     defaultSets: 3, defaultReps: '15-20',   defaultRestSeconds: 45,  notes: 'Mão na nuca, curvar o tronco sobre os joelhos.',                             alternatives: [] },
    { id: 'ex_russian_twist',     name: 'Russian twist',                  muscleGroup: 'Abdômen',           secondaryMuscles: [],                              equipment: 'Peso corporal', type: 'Isolamento', movementPattern: 'Rotação de tronco',    defaultSets: 3, defaultReps: '20-30',   defaultRestSeconds: 45,  notes: 'Pés fora do chão para maior intensidade.',                                   alternatives: [] },
    // Panturrilha
    { id: 'ex_panturrilha_pe',    name: 'Elevação de panturrilha em pé', muscleGroup: 'Panturrilha',       secondaryMuscles: [],                              equipment: 'Máquina',      type: 'Isolamento', movementPattern: 'Elevação de calcanhar', defaultSets: 4, defaultReps: '15-20',  defaultRestSeconds: 60,  notes: 'Amplitude completa, segurar contração no topo.',                              alternatives: [] },
    { id: 'ex_panturrilha_sent',  name: 'Elevação de panturrilha sentado', muscleGroup: 'Panturrilha',     secondaryMuscles: [],                              equipment: 'Máquina',      type: 'Isolamento', movementPattern: 'Elevação de calcanhar', defaultSets: 3, defaultReps: '15-20',  defaultRestSeconds: 60,  notes: 'Ativa o sóleo, músculo profundo da panturrilha.',                             alternatives: [] },
    // Glúteos
    { id: 'ex_gluteo_cabo',       name: 'Glúteo no cabo/máquina',        muscleGroup: 'Glúteos',           secondaryMuscles: [],                              equipment: 'Cabo',         type: 'Isolamento', movementPattern: 'Extensão de quadril',  defaultSets: 3, defaultReps: '15-20',   defaultRestSeconds: 60,  notes: 'Extensão do quadril controlada.',                                             alternatives: [] },
    { id: 'ex_hip_thrust',        name: 'Hip thrust',                     muscleGroup: 'Glúteos',           secondaryMuscles: ['Posterior de coxa'],            equipment: 'Barra',        type: 'Composto',   movementPattern: 'Extensão de quadril',  defaultSets: 4, defaultReps: '10-15',   defaultRestSeconds: 90,  notes: 'Barra apoiada nos quadris com almofada protetora.',                           alternatives: [] },
    { id: 'ex_cadeira_abdutora',  name: 'Cadeira abdutora',              muscleGroup: 'Glúteos',           secondaryMuscles: [],                              equipment: 'Máquina',      type: 'Isolamento', movementPattern: 'Abdução de quadril',   defaultSets: 3, defaultReps: '15-20',   defaultRestSeconds: 60,  notes: 'Segurar a posição aberta por 1 segundo.',                                     alternatives: [] },
    // Posterior de coxa
    { id: 'ex_mesa_flexora',      name: 'Mesa flexora',                   muscleGroup: 'Posterior de coxa', secondaryMuscles: [],                              equipment: 'Máquina',      type: 'Isolamento', movementPattern: 'Flexão de joelho',     defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Não arquear o quadril.',                                                      alternatives: [] },
    { id: 'ex_cadeira_flexora',   name: 'Cadeira flexora',                muscleGroup: 'Posterior de coxa', secondaryMuscles: [],                              equipment: 'Máquina',      type: 'Isolamento', movementPattern: 'Flexão de joelho',     defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Não deixar o quadril levantar.',                                              alternatives: [] },
    { id: 'ex_romeno',            name: 'Levantamento terra romeno',      muscleGroup: 'Posterior de coxa', secondaryMuscles: ['Glúteos', 'Lombar'],            equipment: 'Barra',        type: 'Composto',   movementPattern: 'Extensão de quadril',  defaultSets: 4, defaultReps: '10-12',   defaultRestSeconds: 120, notes: 'Joelhos levemente dobrados, barra próxima ao corpo.',                          alternatives: [] },
    // Lombar
    { id: 'ex_hiperextensao',     name: 'Hiperextensão lombar',           muscleGroup: 'Lombar',            secondaryMuscles: ['Glúteos'],                     equipment: 'Máquina',      type: 'Isolamento', movementPattern: 'Extensão de tronco',   defaultSets: 3, defaultReps: '12-15',   defaultRestSeconds: 60,  notes: 'Não hiperestender a lombar no topo.',                                         alternatives: [] },
    { id: 'ex_terra',             name: 'Levantamento terra',             muscleGroup: 'Lombar',            secondaryMuscles: ['Pernas', 'Glúteos', 'Costas'],  equipment: 'Barra',        type: 'Composto',   movementPattern: 'Levantamento',         defaultSets: 4, defaultReps: '5-8',     defaultRestSeconds: 180, notes: 'Coluna neutra, empurrar o chão com os pés.',                                  alternatives: [] },
    // Cardio
    { id: 'ex_esteira',           name: 'Corrida na esteira',             muscleGroup: 'Cardio',            secondaryMuscles: [],                              equipment: 'Esteira',      type: 'Cardio',     movementPattern: 'Cardio',               defaultSets: 1, defaultReps: '20-40min', defaultRestSeconds: 0,   notes: 'Manter FC entre 120-160 bpm para zona aeróbica.',                             alternatives: [] },
    { id: 'ex_bicicleta',         name: 'Bicicleta ergométrica',          muscleGroup: 'Cardio',            secondaryMuscles: [],                              equipment: 'Máquina',      type: 'Cardio',     movementPattern: 'Cardio',               defaultSets: 1, defaultReps: '20-40min', defaultRestSeconds: 0,   notes: 'Regulagem da sela para extensão adequada do joelho.',                         alternatives: [] },
    { id: 'ex_pular_corda',       name: 'Pular corda',                    muscleGroup: 'Cardio',            secondaryMuscles: ['Panturrilha'],                 equipment: 'Peso corporal', type: 'Cardio',     movementPattern: 'Cardio',               defaultSets: 3, defaultReps: '3-5min',  defaultRestSeconds: 60,  notes: 'Saltos baixos e ritmo constante.',                                            alternatives: [] }
];

// =============================================
//  STORAGE
// =============================================
function carregarBiblioteca() {
    var raw = localStorage.getItem(BLIB_KEY);
    if (raw) {
        try {
            var lib = JSON.parse(raw);
            if (Array.isArray(lib) && lib.length > 0) return _bibMigrarSePreciso(lib);
        } catch(e) {}
    }
    // Inicializa com padrão se vazio
    var padrao = BLIB_PADRAO.slice();
    localStorage.setItem(BLIB_KEY, JSON.stringify(padrao));
    localStorage.setItem(BLIB_VERSION_KEY, String(BLIB_CURRENT_VERSION));
    return padrao;
}

function salvarBiblioteca(lib) {
    localStorage.setItem(BLIB_KEY, JSON.stringify(lib));
}

// =============================================
//  MIGRAÇÃO DE VERSÃO
// =============================================
var BLIB_VERSION_KEY     = 'marceloBibliotecaVersion';
var BLIB_CURRENT_VERSION = 2;

function _bibMigrarSePreciso(lib) {
    var versao = parseInt(localStorage.getItem(BLIB_VERSION_KEY) || '1', 10);
    if (versao >= BLIB_CURRENT_VERSION) return lib;

    var atualizado = false;

    // Mesclar campos novos nos exercícios existentes
    for (var i = 0; i < lib.length; i++) {
        var padrao = null;
        for (var j = 0; j < BLIB_PADRAO.length; j++) {
            if (BLIB_PADRAO[j].id === lib[i].id) { padrao = BLIB_PADRAO[j]; break; }
        }
        if (!padrao) continue;
        if (!lib[i].movementPattern && padrao.movementPattern) {
            lib[i].movementPattern = padrao.movementPattern; atualizado = true;
        }
        if ((!lib[i].alternatives || lib[i].alternatives.length === 0) &&
            padrao.alternatives && padrao.alternatives.length > 0) {
            lib[i].alternatives = padrao.alternatives.slice(); atualizado = true;
        }
        if ((!lib[i].secondaryMuscles || lib[i].secondaryMuscles.length === 0) &&
            padrao.secondaryMuscles && padrao.secondaryMuscles.length > 0) {
            lib[i].secondaryMuscles = padrao.secondaryMuscles.slice(); atualizado = true;
        }
    }

    // Adicionar exercícios novos que não existem ainda
    for (var p = 0; p < BLIB_PADRAO.length; p++) {
        var existe = false;
        for (var k = 0; k < lib.length; k++) {
            if (lib[k].id === BLIB_PADRAO[p].id) { existe = true; break; }
        }
        if (!existe) { lib.push(BLIB_PADRAO[p]); atualizado = true; }
    }

    if (atualizado) salvarBiblioteca(lib);
    localStorage.setItem(BLIB_VERSION_KEY, String(BLIB_CURRENT_VERSION));
    return lib;
}

// =============================================
//  RANKING DE SUBSTITUIÇÕES
// =============================================
function _calcSubstScore(currentEx, candidateEx) {
    var score = 0;
    var reasons = [];

    if (!currentEx || !candidateEx) return { score: 0, reasons: ['Dados insuficientes.'] };
    if (currentEx.id === candidateEx.id) return { score: -999, reasons: ['Mesmo exercício.'] };

    if (Array.isArray(currentEx.alternatives) && currentEx.alternatives.indexOf(candidateEx.id) >= 0) {
        score += 50;
        reasons.push('Substituto direto cadastrado.');
    }

    if (currentEx.muscleGroup && candidateEx.muscleGroup) {
        if (currentEx.muscleGroup === candidateEx.muscleGroup) {
            score += 30; reasons.push('Mesmo grupo muscular.');
        } else {
            score -= 20; reasons.push('Grupo muscular diferente.');
        }
    }

    if (currentEx.movementPattern && candidateEx.movementPattern &&
        currentEx.movementPattern === candidateEx.movementPattern) {
        score += 25; reasons.push('Mesmo padrão de movimento.');
    }

    if (currentEx.equipment && candidateEx.equipment &&
        currentEx.equipment === candidateEx.equipment) {
        score += 10; reasons.push('Mesmo equipamento.');
    }

    if (currentEx.type && candidateEx.type && currentEx.type === candidateEx.type) {
        score += 8; reasons.push('Mesmo tipo de exercício.');
    }

    var curSec = Array.isArray(currentEx.secondaryMuscles) ? currentEx.secondaryMuscles : [];
    var canSec = Array.isArray(candidateEx.secondaryMuscles) ? candidateEx.secondaryMuscles : [];
    var comum  = curSec.filter(function(m) { return canSec.indexOf(m) >= 0; });
    if (comum.length > 0) {
        score += comum.length * 5; reasons.push('Músculos secundários parecidos.');
    }

    return { score: score, reasons: reasons };
}

function _getCompatLabel(score) {
    if (score >= 85) return 'Muito alta';
    if (score >= 65) return 'Alta';
    if (score >= 45) return 'Média';
    if (score >= 25) return 'Baixa';
    return 'Pouco indicada';
}

function _bibCompatClass(label) {
    if (label === 'Muito alta')    return 'mt-alta';
    if (label === 'Alta')          return 'alta';
    if (label === 'Média')         return 'media';
    if (label === 'Baixa')         return 'baixa';
    return 'fraca';
}

function _getRankedSubsts(currentEx) {
    var lib = carregarBiblioteca();
    var resultado = [];
    for (var i = 0; i < lib.length; i++) {
        var ex = lib[i];
        if (ex.id === currentEx.id) continue;
        var res = _calcSubstScore(currentEx, ex);
        resultado.push({
            id: ex.id, name: ex.name, muscleGroup: ex.muscleGroup,
            equipment: ex.equipment, movementPattern: ex.movementPattern,
            type: ex.type, secondaryMuscles: ex.secondaryMuscles,
            defaultSets: ex.defaultSets, defaultReps: ex.defaultReps,
            defaultRestSeconds: ex.defaultRestSeconds, notes: ex.notes,
            alternatives: ex.alternatives,
            substitutionScore: res.score,
            substitutionReasons: res.reasons,
            compatibilityLabel: _getCompatLabel(res.score)
        });
    }
    resultado.sort(function(a, b) { return b.substitutionScore - a.substitutionScore; });
    return resultado;
}

// =============================================
//  CRUD
// =============================================
function _bibEncontrarPorId(id) {
    var lib = carregarBiblioteca();
    for (var i = 0; i < lib.length; i++) {
        if (lib[i].id === id) return lib[i];
    }
    return null;
}

function _bibDeletar(exId) {
    var ex = _bibEncontrarPorId(exId);
    if (!ex) return;
    if (!confirm('Excluir "' + ex.name + '" da biblioteca?\n\nExercícios já adicionados aos treinos não serão afetados.')) return;
    var lib = carregarBiblioteca().filter(function(e) { return e.id !== exId; });
    salvarBiblioteca(lib);
    _bibRenderLista();
    mostrarNotificacao('🗑️ Exercício excluído da biblioteca!', 'warning');
}

// =============================================
//  FILTRO / BUSCA
// =============================================
function _bibExerciciosFiltrados() {
    var lib = carregarBiblioteca();
    var termo = _bibTermoBusca.toLowerCase();
    return lib.filter(function(ex) {
        var matchGrupo = !_bibFiltroGrupo || ex.muscleGroup === _bibFiltroGrupo;
        var matchBusca = !termo ||
            (ex.name        && ex.name.toLowerCase().indexOf(termo)        >= 0) ||
            (ex.muscleGroup && ex.muscleGroup.toLowerCase().indexOf(termo) >= 0) ||
            (ex.equipment   && ex.equipment.toLowerCase().indexOf(termo)   >= 0);
        return matchGrupo && matchBusca;
    });
}

function _bibSetFiltroGrupo(g) {
    _bibFiltroGrupo = g;
    _bibRenderLista();
}

function _bibSetBusca(v) {
    _bibTermoBusca = v;
    _bibRenderLista();
}

// =============================================
//  HELPERS VISUAIS
// =============================================
var _bibGrupoCores = {
    'Peito': '#F87171',          'Costas': '#60A5FA',
    'Pernas': '#4ADE80',         'Ombros': '#FBBF24',
    'Bíceps': '#C084FC',         'Tríceps': '#F472B6',
    'Abdômen': '#FB923C',        'Panturrilha': '#2DD4BF',
    'Glúteos': '#FB7185',        'Posterior de coxa': '#34D399',
    'Lombar': '#FCD34D',         'Cardio': '#38BDF8'
};

function _bibGrupoCor(grupo) {
    return _bibGrupoCores[grupo] || '#94A3B8';
}

function _bibFormatRest(secs) {
    if (!secs) return '';
    if (secs < 60) return secs + 's';
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    return s > 0 ? m + 'min ' + s + 's' : m + 'min';
}

// =============================================
//  MODAL PRINCIPAL
// =============================================
function verBiblioteca(modoAdd, modoSubst) {
    // Inicializa biblioteca se necessário
    carregarBiblioteca();

    _bibModoAdd   = !!modoAdd;
    _bibModoSubst = modoSubst || null;   // { exercicioIdx, tipoIndex, treinoIndex, onSelect }
    _bibFiltroGrupo = '';
    _bibTermoBusca  = '';

    var modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modal-biblioteca';
    // Quando aberto a partir do modal de substituição (z-index 2100), precisa ficar acima
    if (modoSubst) modal.style.zIndex = '2200';
    modal.addEventListener('click', function(e) {
        if (e.target === modal) _fecharBiblioteca();
    });

    var conteudo = document.createElement('div');
    conteudo.className = 'modal-content modal-biblioteca-content';
    conteudo.id = 'modal-biblioteca-content';

    modal.appendChild(conteudo);
    document.body.appendChild(modal);
    _bibRenderLista();
}

function _fecharBiblioteca() {
    var modal = document.getElementById('modal-biblioteca');
    if (modal) modal.remove();
    _bibModoAdd   = false;
    _bibModoSubst = null;
}

// =============================================
//  VIEW — LISTA DE EXERCÍCIOS
// =============================================
function _bibRenderLista() {
    var conteudo = document.getElementById('modal-biblioteca-content');
    if (!conteudo) return;

    var lib = carregarBiblioteca();

    // Em modoSubst com exercício atual: obter lista rankeada e depois aplicar filtros
    var filtrados;
    if (_bibModoSubst && _bibModoSubst.exercicioAtual) {
        var ranked = _getRankedSubsts(_bibModoSubst.exercicioAtual);
        var termo  = _bibTermoBusca.toLowerCase();
        filtrados  = ranked.filter(function(ex) {
            var matchGrupo = !_bibFiltroGrupo || ex.muscleGroup === _bibFiltroGrupo;
            var matchBusca = !termo ||
                (ex.name        && ex.name.toLowerCase().indexOf(termo)        >= 0) ||
                (ex.muscleGroup && ex.muscleGroup.toLowerCase().indexOf(termo) >= 0) ||
                (ex.equipment   && ex.equipment.toLowerCase().indexOf(termo)   >= 0);
            return matchGrupo && matchBusca;
        });
    } else {
        filtrados = _bibExerciciosFiltrados();
    }

    // Filtro pills
    var pillsHtml = '<button class="bib-pill' + (!_bibFiltroGrupo ? ' ativo' : '') +
        '" onclick="_bibSetFiltroGrupo(\'\')">Todos <span class="bib-pill-count">' + lib.length + '</span></button>';

    GRUPOS_MUSCULARES.forEach(function(g) {
        var cor   = _bibGrupoCor(g);
        var ativo = _bibFiltroGrupo === g ? ' ativo' : '';
        var cnt   = lib.filter(function(e) { return e.muscleGroup === g; }).length;
        if (cnt === 0) return;
        pillsHtml += '<button class="bib-pill' + ativo + '" ' +
            'style="--pill-cor:' + cor + '" ' +
            'onclick="_bibSetFiltroGrupo(' + jsArg(g) + ')">' +
            esc(g) + ' <span class="bib-pill-count">' + cnt + '</span></button>';
    });

    // Cards de exercícios
    var cardsHtml = '';
    if (filtrados.length === 0) {
        cardsHtml = '<div class="bib-empty">' +
            '<div class="bib-empty-icon">🏋</div>' +
            '<p>Nenhum exercício encontrado.</p>' +
            (!_bibModoAdd ? '<button class="btn-bib-novo" onclick="_bibRenderForm(null)">➕ Criar novo exercício</button>' : '') +
        '</div>';
    } else {
        filtrados.forEach(function(ex, exIdx) {
            var cor       = _bibGrupoCor(ex.muscleGroup);
            var secMsc    = (ex.secondaryMuscles && ex.secondaryMuscles.length)
                ? '<div class="bib-card-sec">Secundários: ' + esc(ex.secondaryMuscles.join(', ')) + '</div>'
                : '';
            var notesHtml = ex.notes
                ? '<div class="bib-card-notes">' + esc(ex.notes) + '</div>'
                : '';
            var metaHtml  =
                '<span class="bib-meta-item">📋 ' + esc(String(ex.defaultSets || 3)) + ' séries</span>' +
                '<span class="bib-meta-item">🔢 ' + esc(ex.defaultReps || '10-12') + '</span>' +
                (ex.defaultRestSeconds ? '<span class="bib-meta-item">⏱ ' + esc(_bibFormatRest(ex.defaultRestSeconds)) + '</span>' : '');

            // Ranking extras (apenas em modoSubst com score calculado)
            var rankHtml   = '';
            var compatHtml = '';
            var reasonHtml = '';
            if (_bibModoSubst && typeof ex.substitutionScore !== 'undefined') {
                rankHtml   = '<span class="bib-rank">#' + (exIdx + 1) + '</span>';
                var cls    = _bibCompatClass(ex.compatibilityLabel || '');
                compatHtml = '<span class="bib-compat-badge bib-compat-' + cls + '">' + esc(ex.compatibilityLabel || '') + '</span>';
                var reasons = Array.isArray(ex.substitutionReasons) ? ex.substitutionReasons.slice(0, 3).join(' ') : '';
                if (reasons) reasonHtml = '<div class="bib-reasons">' + esc(reasons) + '</div>';
            }

            var addBtn = _bibModoAdd
                ? '<button class="btn-bib-add-treino" onclick="_bibAddAoTreino(' + jsArg(ex.id) + ')">➕ Adicionar ao treino</button>'
                : '';
            var substBtn = _bibModoSubst
                ? '<button class="btn-bib-add-treino" onclick="_bibConfirmarSubstituicao(' + jsArg(ex.id) + ')">🔄 Usar como substituto</button>'
                : '';
            var editDelBtns = (!_bibModoAdd && !_bibModoSubst)
                ? '<button class="btn-bib-edit" onclick="_bibRenderForm(' + jsArg(ex.id) + ')">✏️</button>' +
                  '<button class="btn-bib-del"  onclick="_bibDeletar(' + jsArg(ex.id) + ')">🗑️</button>'
                : '';

            cardsHtml +=
                '<div class="bib-card">' +
                    '<div class="bib-card-header">' +
                        rankHtml +
                        '<span class="bib-card-nome">' + esc(ex.name) + '</span>' +
                        '<span class="bib-badge bib-badge-grupo" style="background:' + cor + '22;color:' + cor + ';border-color:' + cor + '55">' + esc(ex.muscleGroup) + '</span>' +
                        (ex.equipment ? '<span class="bib-badge bib-badge-equip">' + esc(ex.equipment) + '</span>' : '') +
                        (ex.type      ? '<span class="bib-badge bib-badge-tipo">'  + esc(ex.type)      + '</span>' : '') +
                    '</div>' +
                    compatHtml +
                    reasonHtml +
                    secMsc +
                    '<div class="bib-card-meta">' + metaHtml + '</div>' +
                    notesHtml +
                    '<div class="bib-card-actions">' +
                        addBtn + substBtn + editDelBtns +
                    '</div>' +
                '</div>';
        });
    }

    var subtitulo = _bibModoSubst
        ? 'Escolha o exercício substituto'
        : _bibModoAdd
            ? 'Selecione um exercício para adicionar ao treino'
            : lib.length + ' exercício(s) cadastrado(s)';

    conteudo.innerHTML =
        '<div class="modal-header">' +
            '<h2>📚 Biblioteca de Exercícios</h2>' +
            '<p>' + subtitulo + '</p>' +
        '</div>' +
        '<div class="bib-toolbar">' +
            '<input type="text" class="bib-search" placeholder="🔍 Buscar por nome, grupo ou equipamento..." ' +
                'value="' + esc(_bibTermoBusca) + '" ' +
                'oninput="_bibSetBusca(this.value)">' +
            (!_bibModoAdd && !_bibModoSubst ? '<button class="btn-bib-novo" onclick="_bibRenderForm(null)">➕ Novo</button>' : '') +
        '</div>' +
        '<div class="bib-pills-wrap"><div class="bib-pills">' + pillsHtml + '</div></div>' +
        '<div class="bib-lista">' + cardsHtml + '</div>' +
        '<div class="modal-footer">' +
            '<button class="btn-cancelar" onclick="_fecharBiblioteca()">✕ Fechar</button>' +
        '</div>';

    // Refoca busca se havia texto
    if (_bibTermoBusca) {
        var searchEl = conteudo.querySelector('.bib-search');
        if (searchEl) {
            searchEl.focus();
            searchEl.setSelectionRange(searchEl.value.length, searchEl.value.length);
        }
    }
}

// =============================================
//  VIEW — FORMULÁRIO CRIAR / EDITAR
// =============================================
function _bibRenderForm(exId) {
    var conteudo = document.getElementById('modal-biblioteca-content');
    if (!conteudo) return;

    var ex     = exId ? _bibEncontrarPorId(exId) : null;
    var titulo = ex ? 'Editar Exercício' : 'Novo Exercício';

    var grupoOpts = '<option value="">Selecione...</option>' +
        GRUPOS_MUSCULARES.map(function(g) {
            return '<option value="' + esc(g) + '"' + (ex && ex.muscleGroup === g ? ' selected' : '') + '>' + esc(g) + '</option>';
        }).join('');

    var equipOpts = '<option value="">Selecione...</option>' +
        EQUIPAMENTOS_BLIB.map(function(e) {
            return '<option value="' + esc(e) + '"' + (ex && ex.equipment === e ? ' selected' : '') + '>' + esc(e) + '</option>';
        }).join('');

    var tipoOpts = '<option value="">Selecione...</option>' +
        TIPOS_EXERCICIO.map(function(t) {
            return '<option value="' + esc(t) + '"' + (ex && ex.type === t ? ' selected' : '') + '>' + esc(t) + '</option>';
        }).join('');

    var secVal   = ex && ex.secondaryMuscles ? ex.secondaryMuscles.join(', ') : '';
    var setsVal  = ex ? (ex.defaultSets  || 3)      : 3;
    var repsVal  = ex ? (ex.defaultReps  || '10-12') : '10-12';
    var restVal  = ex ? (ex.defaultRestSeconds != null ? ex.defaultRestSeconds : 90) : 90;
    var notesVal = ex ? (ex.notes || '') : '';

    conteudo.innerHTML =
        '<div class="modal-header">' +
            '<h2>📚 ' + esc(titulo) + '</h2>' +
            '<p>Preencha os dados do exercício</p>' +
        '</div>' +
        '<div class="bib-form">' +
            '<div class="bib-form-row">' +
                '<div class="bib-form-field bib-form-field--full">' +
                    '<label>Nome do exercício *</label>' +
                    '<input type="text" id="bib-f-nome" class="bib-input" placeholder="Ex: Supino reto" value="' + esc(ex ? ex.name : '') + '">' +
                '</div>' +
            '</div>' +
            '<div class="bib-form-row bib-form-row--2">' +
                '<div class="bib-form-field">' +
                    '<label>Grupo muscular *</label>' +
                    '<select id="bib-f-grupo" class="bib-input">' + grupoOpts + '</select>' +
                '</div>' +
                '<div class="bib-form-field">' +
                    '<label>Equipamento</label>' +
                    '<select id="bib-f-equip" class="bib-input">' + equipOpts + '</select>' +
                '</div>' +
            '</div>' +
            '<div class="bib-form-row bib-form-row--2">' +
                '<div class="bib-form-field">' +
                    '<label>Tipo</label>' +
                    '<select id="bib-f-tipo" class="bib-input">' + tipoOpts + '</select>' +
                '</div>' +
                '<div class="bib-form-field">' +
                    '<label>Músculos secundários</label>' +
                    '<input type="text" id="bib-f-sec" class="bib-input" placeholder="Ex: Tríceps, Ombros" value="' + esc(secVal) + '">' +
                '</div>' +
            '</div>' +
            '<div class="bib-form-row bib-form-row--3">' +
                '<div class="bib-form-field">' +
                    '<label>Séries padrão</label>' +
                    '<input type="number" id="bib-f-sets" class="bib-input" min="1" max="10" value="' + setsVal + '">' +
                '</div>' +
                '<div class="bib-form-field">' +
                    '<label>Reps padrão</label>' +
                    '<input type="text" id="bib-f-reps" class="bib-input" placeholder="8-12" value="' + esc(repsVal) + '">' +
                '</div>' +
                '<div class="bib-form-field">' +
                    '<label>Descanso (seg)</label>' +
                    '<input type="number" id="bib-f-rest" class="bib-input" min="0" max="600" value="' + restVal + '">' +
                '</div>' +
            '</div>' +
            '<div class="bib-form-row">' +
                '<div class="bib-form-field bib-form-field--full">' +
                    '<label>Observações</label>' +
                    '<textarea id="bib-f-notes" class="bib-input bib-textarea" ' +
                        'placeholder="Dicas de execução, variações, cuidados...">' + esc(notesVal) + '</textarea>' +
                '</div>' +
            '</div>' +
            (exId ?
            '<div class="bib-form-row">' +
                '<div class="bib-form-field bib-form-field--full">' +
                    '<label>Alternativas <span style="font-weight:400;opacity:.6">(substitutos para este exercício)</span></label>' +
                    '<div class="bib-alts-wrap">' +
                        '<div id="bib-f-alts-list" class="bib-alts-list"></div>' +
                        '<button type="button" class="btn-bib-add-alt" onclick="_bibPickAlternativa(' + jsArg(exId) + ')">➕ Adicionar alternativa</button>' +
                    '</div>' +
                '</div>' +
            '</div>'
            : '') +
            '<div class="bib-form-actions">' +
                '<button class="btn-salvar" onclick="_bibSalvarForm(' + jsArg(exId) + ')">💾 Salvar</button>' +
                '<button class="btn-cancelar" onclick="_bibRenderLista()">❌ Cancelar</button>' +
            '</div>' +
        '</div>';

    var nomeInput = document.getElementById('bib-f-nome');
    if (nomeInput) { nomeInput.focus(); nomeInput.select(); }

    // Render alternatives list if editing
    if (exId) _bibRenderAlternativas(exId);
}

// =============================================
//  SALVAR FORMULÁRIO
// =============================================
function _bibSalvarForm(exId) {
    var nome  = (document.getElementById('bib-f-nome').value || '').trim();
    var grupo = document.getElementById('bib-f-grupo').value;
    var equip = document.getElementById('bib-f-equip').value;
    var tipo  = document.getElementById('bib-f-tipo').value;
    var sec   = (document.getElementById('bib-f-sec').value || '').trim();
    var sets  = parseInt(document.getElementById('bib-f-sets').value) || 3;
    var reps  = (document.getElementById('bib-f-reps').value || '').trim() || '10-12';
    var rest  = parseInt(document.getElementById('bib-f-rest').value);
    if (isNaN(rest)) rest = 90;
    var notes = (document.getElementById('bib-f-notes').value || '').trim();

    if (!nome)  { mostrarNotificacao('⚠️ Nome é obrigatório!', 'warning'); return; }
    if (!grupo) { mostrarNotificacao('⚠️ Grupo muscular é obrigatório!', 'warning'); return; }
    if (sets < 1 || sets > 10) { mostrarNotificacao('⚠️ Séries deve ser entre 1 e 10!', 'warning'); return; }

    var secArr = sec ? sec.split(',').map(function(s) { return s.trim(); }).filter(Boolean) : [];
    var lib    = carregarBiblioteca();

    if (exId) {
        // Editar existente
        var idx = -1;
        for (var i = 0; i < lib.length; i++) {
            if (lib[i].id === exId) { idx = i; break; }
        }
        if (idx >= 0) {
            lib[idx].name               = nome;
            lib[idx].muscleGroup        = grupo;
            lib[idx].equipment          = equip;
            lib[idx].type               = tipo;
            lib[idx].secondaryMuscles   = secArr;
            lib[idx].defaultSets        = sets;
            lib[idx].defaultReps        = reps;
            lib[idx].defaultRestSeconds = rest;
            lib[idx].notes              = notes;
        }
        mostrarNotificacao('✅ Exercício atualizado!');
    } else {
        // Criar novo — gera ID único a partir do nome
        var baseId = 'ex_' + nome.toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 30);
        var novoId = baseId + '_' + gerarId();
        lib.push({
            id: novoId,
            name: nome,
            muscleGroup: grupo,
            secondaryMuscles: secArr,
            equipment: equip,
            type: tipo,
            defaultSets: sets,
            defaultReps: reps,
            defaultRestSeconds: rest,
            notes: notes,
            alternatives: []
        });
        mostrarNotificacao('✅ Exercício adicionado à biblioteca!');
    }

    salvarBiblioteca(lib);
    _bibRenderLista();
}

// =============================================
//  ADICIONAR AO TREINO (modo add)
// =============================================
function _bibAddAoTreino(exId) {
    var ex = _bibEncontrarPorId(exId);
    if (!ex) return;

    var lista = document.getElementById('exercicios-lista');
    if (!lista) {
        mostrarNotificacao('⚠️ Abra o editor de treino primeiro!', 'warning');
        return;
    }

    var btnAdd = lista.querySelector('.btn-add');
    var novos  = lista.querySelectorAll('.exercicio-edit');
    var exObj  = {
        nome: ex.name,
        _libId: ex.id,
        muscleGroup: ex.muscleGroup,
        defaultSets: ex.defaultSets,
        defaultReps: ex.defaultReps,
        defaultRestSeconds: ex.defaultRestSeconds,
        notes: ex.notes
    };
    var novoItem = criarItemExercicioEdicao(exObj, novos.length);
    lista.insertBefore(novoItem, btnAdd);

    _fecharBiblioteca();
    mostrarNotificacao('➕ ' + ex.name + ' adicionado ao treino!');
}

// =============================================
//  SUBSTITUIÇÃO DURANTE O TREINO
// =============================================
function _bibConfirmarSubstituicao(novoExId) {
    var ctx = _bibModoSubst;
    if (!ctx || !ctx.onSelect) { _fecharBiblioteca(); return; }
    var novoEx = _bibEncontrarPorId(novoExId);
    if (!novoEx) { mostrarNotificacao('⚠️ Exercício não encontrado!', 'warning'); return; }
    _fecharBiblioteca();
    ctx.onSelect(novoEx);
}

// =============================================
//  GESTÃO DE ALTERNATIVAS (na biblioteca)
// =============================================
function _bibGetAlternativas(exId) {
    var ex = _bibEncontrarPorId(exId);
    if (!ex || !Array.isArray(ex.alternatives)) return [];
    return ex.alternatives;
}

function _bibAddAlternativa(exId, altId) {
    var lib = carregarBiblioteca();
    for (var i = 0; i < lib.length; i++) {
        if (lib[i].id === exId) {
            if (!Array.isArray(lib[i].alternatives)) lib[i].alternatives = [];
            if (lib[i].alternatives.indexOf(altId) === -1) lib[i].alternatives.push(altId);
            break;
        }
    }
    salvarBiblioteca(lib);
}

function _bibRemoveAlternativa(exId, altId) {
    var lib = carregarBiblioteca();
    for (var i = 0; i < lib.length; i++) {
        if (lib[i].id === exId) {
            lib[i].alternatives = (lib[i].alternatives || []).filter(function(a) { return a !== altId; });
            break;
        }
    }
    salvarBiblioteca(lib);
    _bibRenderAlternativas(exId);
}

// Renderiza a seção de alternativas no formulário de edição
function _bibRenderAlternativas(exId) {
    var container = document.getElementById('bib-f-alts-list');
    if (!container) return;
    var lib  = carregarBiblioteca();
    var alts = [];
    for (var i = 0; i < lib.length; i++) {
        if (lib[i].id === exId) { alts = lib[i].alternatives || []; break; }
    }

    if (alts.length === 0) {
        container.innerHTML = '<span class="bib-alts-empty">Nenhuma alternativa cadastrada.</span>';
        return;
    }
    container.innerHTML = alts.map(function(altId) {
        var altEx = _bibEncontrarPorId(altId);
        var nome  = altEx ? altEx.name : altId;
        var cor   = altEx ? _bibGrupoCor(altEx.muscleGroup) : '#94A3B8';
        return '<span class="bib-alt-tag">' +
            '<span class="bib-alt-nome" style="color:' + cor + '">' + esc(nome) + '</span>' +
            '<button class="bib-alt-del" onclick="_bibRemoveAlternativa(' + jsArg(exId) + ',' + jsArg(altId) + ')">×</button>' +
            '</span>';
    }).join('');
}

// Abre picker para adicionar alternativa ao exercício exId
function _bibPickAlternativa(exId) {
    var currentAlts = _bibGetAlternativas(exId);
    var lib         = carregarBiblioteca();

    // Lista exercícios do mesmo grupo muscular que não estejam já nas alternativas
    var ex = _bibEncontrarPorId(exId);
    if (!ex) return;

    var candidatos = lib.filter(function(e) {
        return e.id !== exId && currentAlts.indexOf(e.id) === -1;
    });

    // Abre mini-modal para seleção
    var old = document.getElementById('modal-bib-pick-alt');
    if (old) old.remove();

    var modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modal-bib-pick-alt';
    modal.addEventListener('click', function(e) { if (e.target === modal) modal.remove(); });

    var conteudo = document.createElement('div');
    conteudo.className = 'modal-content';
    conteudo.style.cssText = 'max-width:480px;max-height:70vh;display:flex;flex-direction:column;';

    // Filtrar candidatos do mesmo grupo primeiro, depois resto
    var mesmoGrupo = candidatos.filter(function(e) { return e.muscleGroup === ex.muscleGroup; });
    var outroGrupo = candidatos.filter(function(e) { return e.muscleGroup !== ex.muscleGroup; });
    var ordenados  = mesmoGrupo.concat(outroGrupo);

    var listaHtml = ordenados.map(function(c) {
        var cor = _bibGrupoCor(c.muscleGroup);
        return '<div class="bib-pick-item" onclick="_bibPickAltSelecionar(' + jsArg(exId) + ',' + jsArg(c.id) + ')">' +
            '<span class="bib-pick-nome">' + esc(c.name) + '</span>' +
            '<span class="bib-badge bib-badge-grupo" style="background:' + cor + '22;color:' + cor + ';border-color:' + cor + '55">' + esc(c.muscleGroup) + '</span>' +
            '</div>';
    }).join('') || '<p style="padding:12px;color:rgba(255,255,255,0.45)">Nenhum exercício disponível.</p>';

    conteudo.innerHTML =
        '<div class="modal-header"><h2>➕ Adicionar alternativa</h2><p>Selecione o exercício alternativo</p></div>' +
        '<div style="overflow-y:auto;flex:1;padding:0 16px 8px">' + listaHtml + '</div>' +
        '<div class="modal-footer"><button class="btn-cancelar" onclick="document.getElementById(\'modal-bib-pick-alt\').remove()">Cancelar</button></div>';

    modal.appendChild(conteudo);
    document.body.appendChild(modal);
}

function _bibPickAltSelecionar(exId, altId) {
    _bibAddAlternativa(exId, altId);
    var m = document.getElementById('modal-bib-pick-alt');
    if (m) m.remove();
    _bibRenderAlternativas(exId);
    mostrarNotificacao('✅ Alternativa adicionada!');
}
