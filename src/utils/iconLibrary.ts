import { ViewType } from '../types/workspace';

export interface IconEntry {
  emoji: string;
  keywords: string;
}

export interface IconCategory {
  id: string;
  label: string;
  icons: IconEntry[];
}

export const ICON_CATEGORIES: IconCategory[] = [
  {
    id: 'estudos',
    label: 'Estudos',
    icons: [
      { emoji: '📚', keywords: 'livros biblioteca estudo materias concurso' },
      { emoji: '📖', keywords: 'livro leitura portugues resumo' },
      { emoji: '🎓', keywords: 'formatura curso faculdade concurso aula' },
      { emoji: '📝', keywords: 'nota anotacao redacao texto documento' },
      { emoji: '📄', keywords: 'documento pagina folha texto' },
      { emoji: '✏️', keywords: 'lapis escrever editar rascunho' },
      { emoji: '🧠', keywords: 'cerebro mente memoria ideia revisao' },
      { emoji: '💡', keywords: 'lampada ideia insight dica' },
      { emoji: '🔬', keywords: 'ciencia laboratorio pesquisa biologia' },
      { emoji: '🧪', keywords: 'quimica experimento teste' },
      { emoji: '🧮', keywords: 'matematica calculo exatas numeros' },
      { emoji: '📐', keywords: 'geometria fisica desenho tecnico' },
      { emoji: '📓', keywords: 'caderno diario notas' },
      { emoji: '📔', keywords: 'caderno capa estudo' },
      { emoji: '📒', keywords: 'bloco notas amarelo' },
      { emoji: '📑', keywords: 'marcador indice sumario edital' },
      { emoji: '🔖', keywords: 'favorito marcador leitura' },
      { emoji: '🗒️', keywords: 'bloco espiral lista' },
      { emoji: '📌', keywords: 'alfinete fixar importante' },
      { emoji: '📎', keywords: 'clipe anexo arquivo' },
      { emoji: '🖊️', keywords: 'caneta assinar escrever' },
      { emoji: '🏫', keywords: 'escola ensino academia' },
      { emoji: '📜', keywords: 'pergaminho historia norma decreto' },
      { emoji: '❓', keywords: 'questao pergunta duvida prova' },
    ],
  },
  {
    id: 'direito',
    label: 'Direito & Polícia',
    icons: [
      { emoji: '⚖️', keywords: 'direito justica lei penal constitucional civil' },
      { emoji: '🏛️', keywords: 'tribunal tj stf stj estado administrativo' },
      { emoji: '👮', keywords: 'policia pf prf pm pc agente delegado' },
      { emoji: '🚔', keywords: 'viatura prf policia transito patrulha' },
      { emoji: '🚨', keywords: 'alerta emergencia sirene operacao' },
      { emoji: '🛡️', keywords: 'escudo seguranca defesa protecao' },
      { emoji: '🕵️', keywords: 'investigacao detetive inteligencia osint' },
      { emoji: '🔍', keywords: 'lupa busca pesquisa analise evidencia' },
      { emoji: '🔎', keywords: 'lupa pericia inspecao' },
      { emoji: '📋', keywords: 'prancheta relatorio inquerito bo' },
      { emoji: '🗂️', keywords: 'arquivo processo pasta dossie' },
      { emoji: '🗃️', keywords: 'banco dados fichario cadastro' },
      { emoji: '🔐', keywords: 'cofre sigilo criptografia senha' },
      { emoji: '🔒', keywords: 'cadeado privado restrito' },
      { emoji: '🔑', keywords: 'chave acesso credencial' },
      { emoji: '🎯', keywords: 'alvo objetivo meta foco tatico' },
      { emoji: '🧭', keywords: 'bussola direcao estrategia mapa' },
      { emoji: '📡', keywords: 'antena comunicacao interceptacao sinal' },
      { emoji: '🛰️', keywords: 'satelite rastreamento geo' },
      { emoji: '🪪', keywords: 'identidade cracha documento cadastro' },
      { emoji: '🎖️', keywords: 'medalha honra merito patente' },
      { emoji: '🚦', keywords: 'transito ctb semaforo prf' },
      { emoji: '⚠️', keywords: 'aviso atencao risco alerta' },
      { emoji: '🚩', keywords: 'bandeira marco alerta ponto' },
    ],
  },
  {
    id: 'trabalho',
    label: 'Trabalho',
    icons: [
      { emoji: '💼', keywords: 'trabalho pasta escritorio carreira' },
      { emoji: '🚀', keywords: 'foguete projeto lancamento startup' },
      { emoji: '⚡', keywords: 'raio rapido produtividade energia' },
      { emoji: '🔥', keywords: 'fogo prioridade urgente destaque' },
      { emoji: '✅', keywords: 'check concluido tarefa checklist' },
      { emoji: '📊', keywords: 'grafico relatorio metricas kpi' },
      { emoji: '📈', keywords: 'crescimento evolucao meta' },
      { emoji: '📉', keywords: 'queda analise risco' },
      { emoji: '📅', keywords: 'calendario diario agenda data' },
      { emoji: '📆', keywords: 'cronograma planejamento semana' },
      { emoji: '⏰', keywords: 'relogio prazo alarme pomodoro' },
      { emoji: '⏳', keywords: 'ampulheta tempo espera' },
      { emoji: '🏆', keywords: 'trofeu conquista objetivo aprovacao' },
      { emoji: '🥇', keywords: 'primeiro lugar vitoria meta' },
      { emoji: '🧩', keywords: 'quebra cabeca template modulo integracao' },
      { emoji: '🛠️', keywords: 'ferramentas manutencao ajuste' },
      { emoji: '⚙️', keywords: 'engrenagem configuracao sistema automacao' },
      { emoji: '🔧', keywords: 'chave ajuste reparo' },
      { emoji: '📦', keywords: 'caixa pacote entrega backup' },
      { emoji: '📁', keywords: 'pasta espaco diretorio' },
      { emoji: '📂', keywords: 'pasta aberta arquivos' },
      { emoji: '📬', keywords: 'inbox caixa entrada correio' },
      { emoji: '🤝', keywords: 'reuniao parceria acordo cliente' },
      { emoji: '👥', keywords: 'equipe time pessoas contatos' },
    ],
  },
  {
    id: 'financas',
    label: 'Finanças',
    icons: [
      { emoji: '💰', keywords: 'dinheiro financas orcamento sefa tributario' },
      { emoji: '💵', keywords: 'nota dolar dinheiro pagamento' },
      { emoji: '💳', keywords: 'cartao credito debito gastos' },
      { emoji: '🏦', keywords: 'banco conta investimento tesouro' },
      { emoji: '💎', keywords: 'diamante valor premium ativo' },
      { emoji: '🪙', keywords: 'moeda economia poupanca' },
      { emoji: '🧾', keywords: 'recibo nota fiscal imposto contabilidade' },
      { emoji: '💹', keywords: 'bolsa acoes mercado grafico' },
      { emoji: '🏢', keywords: 'empresa escritorio corporativo' },
      { emoji: '🏪', keywords: 'loja comercio negocio' },
      { emoji: '🛒', keywords: 'compras mercado lista' },
      { emoji: '🏷️', keywords: 'etiqueta preco tag categoria' },
      { emoji: '💸', keywords: 'despesa gasto saida' },
      { emoji: '🎁', keywords: 'presente bonus premio' },
      { emoji: '📲', keywords: 'pix transferencia celular' },
      { emoji: '📑', keywords: 'contrato balanco extrato' },
    ],
  },
  {
    id: 'tech',
    label: 'Tecnologia',
    icons: [
      { emoji: '💻', keywords: 'notebook computador codigo dev programacao' },
      { emoji: '🖥️', keywords: 'desktop monitor servidor linux' },
      { emoji: '📱', keywords: 'celular mobile app pwa' },
      { emoji: '⌨️', keywords: 'teclado atalho digitacao' },
      { emoji: '🤖', keywords: 'robo ia automacao bot' },
      { emoji: '🧬', keywords: 'dna dados arquitetura estrutura' },
      { emoji: '🌐', keywords: 'web internet rede site' },
      { emoji: '☁️', keywords: 'nuvem cloud sync servidor' },
      { emoji: '💾', keywords: 'disquete salvar backup banco' },
      { emoji: '🔌', keywords: 'plugin api conexao integracao' },
      { emoji: '🔋', keywords: 'bateria energia status' },
      { emoji: '🕹️', keywords: 'controle jogo lazer' },
      { emoji: '🎮', keywords: 'game entretenimento' },
      { emoji: '🔗', keywords: 'link conexao relacao backlink' },
      { emoji: '🧱', keywords: 'bloco componente estrutura' },
      { emoji: '🧰', keywords: 'caixa ferramentas kit utilidades' },
    ],
  },
  {
    id: 'arte',
    label: 'Criatividade',
    icons: [
      { emoji: '🎨', keywords: 'arte paleta whiteboard design quadro' },
      { emoji: '🖌️', keywords: 'pincel desenho pintura' },
      { emoji: '🎬', keywords: 'cinema video filme roteiro' },
      { emoji: '🎥', keywords: 'camera gravacao aula' },
      { emoji: '📷', keywords: 'foto imagem fotografia' },
      { emoji: '🎵', keywords: 'musica audio som' },
      { emoji: '🎧', keywords: 'fone podcast foco estudo' },
      { emoji: '🎤', keywords: 'microfone voz palestra' },
      { emoji: '✨', keywords: 'brilho destaque novo especial' },
      { emoji: '🌟', keywords: 'estrela favorito importante' },
      { emoji: '💫', keywords: 'estrela movimento magia' },
      { emoji: '🌈', keywords: 'arco iris cores tema' },
      { emoji: '🦋', keywords: 'borboleta transformacao leve' },
      { emoji: '🌸', keywords: 'flor primavera delicado' },
      { emoji: '🍀', keywords: 'trevo sorte verde' },
      { emoji: '🪴', keywords: 'planta jardim cultivo' },
    ],
  },
  {
    id: 'espaco',
    label: 'Espaço & Natureza',
    icons: [
      { emoji: '🪐', keywords: 'planeta saturno espaco universo' },
      { emoji: '🌍', keywords: 'terra mundo global geografia' },
      { emoji: '🌙', keywords: 'lua noite escuro amoled' },
      { emoji: '☀️', keywords: 'sol dia claro luz' },
      { emoji: '⭐', keywords: 'estrela destaque' },
      { emoji: '☄️', keywords: 'cometa meteoro rapido' },
      { emoji: '🌌', keywords: 'galaxia universo cosmos' },
      { emoji: '🛸', keywords: 'ovni nave alien espaco' },
      { emoji: '🏔️', keywords: 'montanha desafio topo meta' },
      { emoji: '🌊', keywords: 'onda mar fluxo calma' },
      { emoji: '❄️', keywords: 'neve frio gelo' },
      { emoji: '🌲', keywords: 'arvore floresta natureza' },
      { emoji: '🦅', keywords: 'aguia visao liberdade foco' },
      { emoji: '🦁', keywords: 'leao forca lideranca' },
      { emoji: '🐺', keywords: 'lobo estrategia equipe' },
      { emoji: '🐾', keywords: 'pegada pet animal' },
    ],
  },
  {
    id: 'rotina',
    label: 'Rotina & Vida',
    icons: [
      { emoji: '🏠', keywords: 'casa inicio home pessoal' },
      { emoji: '☕', keywords: 'cafe manha foco pausa' },
      { emoji: '🍵', keywords: 'cha calma leitura' },
      { emoji: '🍎', keywords: 'maca saude alimentacao' },
      { emoji: '🥗', keywords: 'salada dieta nutricao' },
      { emoji: '🏋️', keywords: 'treino academia taf exercicio' },
      { emoji: '🏃', keywords: 'corrida taf esporte meta' },
      { emoji: '🚴', keywords: 'bicicleta ciclismo esporte' },
      { emoji: '🧘', keywords: 'meditacao zen foco paz' },
      { emoji: '❤️', keywords: 'coracao saude familia amor' },
      { emoji: '🩺', keywords: 'medico saude consulta exame' },
      { emoji: '💤', keywords: 'sono descanso rotina' },
      { emoji: '✈️', keywords: 'viagem aviao ferias destino' },
      { emoji: '🚗', keywords: 'carro veiculo transito' },
      { emoji: '🗺️', keywords: 'mapa rota viagem plano' },
      { emoji: '🎒', keywords: 'mochila estudo viagem' },
    ],
  },
  {
    id: 'simbolos',
    label: 'Símbolos',
    icons: [
      { emoji: '🔴', keywords: 'vermelho urgente critico' },
      { emoji: '🟠', keywords: 'laranja alerta medio' },
      { emoji: '🟡', keywords: 'amarelo atencao pendente' },
      { emoji: '🟢', keywords: 'verde ativo ok concluido' },
      { emoji: '🔵', keywords: 'azul info padrao' },
      { emoji: '🟣', keywords: 'roxo especial violeta' },
      { emoji: '⚫', keywords: 'preto escuro neutro' },
      { emoji: '⚪', keywords: 'branco claro neutro' },
      { emoji: '🔷', keywords: 'losango azul entidade' },
      { emoji: '🔶', keywords: 'losango laranja item' },
      { emoji: '💠', keywords: 'diamante azul registro' },
      { emoji: '💬', keywords: 'comentario conversa chat' },
      { emoji: '🔔', keywords: 'notificacao lembrete sino' },
      { emoji: '❗', keywords: 'exclamacao importante' },
      { emoji: '✔️', keywords: 'check feito' },
      { emoji: '❌', keywords: 'erro cancelado' },
    ],
  },
];

export const ALL_ICONS: IconEntry[] = ICON_CATEGORIES.flatMap((c) => c.icons);

export type CreatableItemKind =
  | 'space'
  | 'document'
  | 'database'
  | 'entity'
  | 'view'
  | 'whiteboard'
  | 'template';

const KEYWORD_ICON_RULES: Array<[RegExp, string]> = [
  [/\b(direito|penal|constitucional|civil|administrativo|processo|lei|norma|jurisprud)/i, '⚖️'],
  [/\b(prf|transito|ctb|rodov)/i, '🚔'],
  [/\b(pf|pm|pc|polic|delegad|seguranc|tatic)/i, '👮'],
  [/\b(investig|osint|inquerito|evidenc|suspeit|caso)/i, '🕵️'],
  [/\b(financ|dinheiro|orcamento|gasto|despesa|sefa|tribut|contab|impost|banco)/i, '💰'],
  [/\b(concurso|edital|prova|simulado|estudo|materia|aula|curso)/i, '🎓'],
  [/\b(portugues|redacao|gramatica|leitura|livro|resumo)/i, '📖'],
  [/\b(matematica|raciocinio|logica|calculo|fisica|estatistica)/i, '🧮'],
  [/\b(informatica|codigo|dev|program|sistema|tech|api|server|linux|software)/i, '💻'],
  [/\b(diario|hoje|agenda|calendario|rotina|semana)/i, '📅'],
  [/\b(tarefa|todo|checklist|acao|pendenc)/i, '✅'],
  [/\b(projeto|roadmap|sprint|lancamento|meta|objetivo)/i, '🚀'],
  [/\b(ideia|insight|brainstorm|nota|rascunho)/i, '💡'],
  [/\b(reuniao|ata|cliente|crm|contato|equipe|time)/i, '🤝'],
  [/\b(treino|taf|academia|corrida|saude|dieta|medico)/i, '🏋️'],
  [/\b(viagem|ferias|roteiro|mapa)/i, '✈️'],
  [/\b(casa|pessoal|familia|vida)/i, '🏠'],
  [/\b(inbox|caixa|triagem|captura)/i, '📥'],
  [/\b(grafico|relatorio|kpi|metrica|dashboard)/i, '📊'],
  [/\b(quadro|whiteboard|canvas|fluxo|diagrama|design)/i, '🎨'],
  [/\b(tutorial|guia|manual|ajuda)/i, '🧭'],
];

function defaultIconForViewType(viewType?: ViewType): string {
  switch (viewType) {
    case 'board':
      return '🗂️';
    case 'list':
      return '📋';
    case 'calendar':
      return '📅';
    case 'timeline':
      return '📈';
    case 'gallery':
      return '🖼️';
    case 'feed':
      return '📰';
    case 'form':
      return '📝';
    case 'table':
    default:
      return '📊';
  }
}

export function pickDefaultIcon(
  kind: CreatableItemKind,
  name?: string,
  viewType?: ViewType
): string {
  const normalized = (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (normalized) {
    for (const [pattern, emoji] of KEYWORD_ICON_RULES) {
      if (pattern.test(normalized)) return emoji;
    }
  }

  switch (kind) {
    case 'space':
      return '📁';
    case 'document':
      return '📄';
    case 'database':
      return '🗃️';
    case 'entity':
      return '📌';
    case 'view':
      return defaultIconForViewType(viewType);
    case 'whiteboard':
      return '🎨';
    case 'template':
      return '🧩';
  }
}

export function pickRandomIcon(): string {
  const idx = Math.floor(Math.random() * ALL_ICONS.length);
  return ALL_ICONS[idx]?.emoji || '✨';
}
