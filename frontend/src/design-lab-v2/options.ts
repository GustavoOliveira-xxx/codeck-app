// Opções do estúdio do lab 2: paletas, estilos de botão, cantos, tamanho de texto e as três novas direções.
// Os valores casam com os atributos de .lab-mix em options.css (data-pal, data-btn, data-corner, data-text).

export type PaletteId = 'ametista' | 'galaxia' | 'synthwave' | 'matrix' | 'brasa' | 'contraste';
export type ButtonStyleId = 'espesso' | 'pilula' | 'neon' | 'pixel';
export type CornerId = 'arredondado' | 'reto';
export type TextSizeId = 'normal' | 'grande';

export const PALETTES: { id: PaletteId; label: string; detail: string; swatch: [string, string, string] }[] = [
  { id: 'ametista', label: 'Ametista', detail: 'Roxo e dourado do CodeCK sobre violeta profundo. É a paleta da marca.', swatch: ['#15101e', '#7c3aed', '#f5b829'] },
  { id: 'galaxia', label: 'Galáxia', detail: 'Azul-noite com violeta e um dourado quente para conquistas.', swatch: ['#0d1330', '#5b5bf0', '#ffc94d'] },
  { id: 'synthwave', label: 'Synthwave', detail: 'Magenta e ciano sobre roxo escuro, energia de fliperama.', swatch: ['#1b0829', '#d6249f', '#2de2e6'] },
  { id: 'matrix', label: 'Matrix', detail: 'Verde de terminal sobre preto esverdeado, para quem gosta de console.', swatch: ['#06120a', '#15803d', '#d7f542'] },
  { id: 'brasa', label: 'Brasa', detail: 'Vinho e laranja quente, combina com a chama da ofensiva.', swatch: ['#1e0a0d', '#c2410c', '#ffb020'] },
  { id: 'contraste', label: 'Alto contraste', detail: 'Preto puro, branco e amarelo, com bordas reforçadas para baixa visão.', swatch: ['#000000', '#1d4ed8', '#ffe600'] },
];

export const BUTTON_STYLES: { id: ButtonStyleId; label: string; detail: string }[] = [
  { id: 'espesso', label: 'Espesso', detail: 'Base grossa: a face desce e a sombra encurta ao apertar.' },
  { id: 'pilula', label: 'Pílula', detail: 'Totalmente arredondado, base fina e brilho na face.' },
  { id: 'neon', label: 'Neon', detail: 'Face escura com contorno luminoso; o brilho cresce ao apertar.' },
  { id: 'pixel', label: 'Pixel', detail: 'Cantos em degrau e sombra dura que some quando o botão desce.' },
];

export const CORNERS: { id: CornerId; label: string; detail: string }[] = [
  { id: 'arredondado', label: 'Arredondado', detail: 'Cartões e botões com cantos suaves.' },
  { id: 'reto', label: 'Reto', detail: 'Cantos de 4 px em cartões, opções e botões.' },
];

export const TEXT_SIZES: { id: TextSizeId; label: string; detail: string }[] = [
  { id: 'normal', label: 'Normal', detail: 'Tamanho padrão do app.' },
  { id: 'grande', label: 'Grande', detail: 'Tudo 15% maior, para leitura confortável.' },
];

export const NEW_PROPOSALS: { id: 'trilha' | 'terminal' | 'arcade'; name: string; mark: string; best: string; tradeoff: string }[] = [
  {
    id: 'trilha', name: 'Trilha', mark: 'Caminho em zigue-zague e lição em tela de foco',
    best: 'Faz melhor a sensação de jogo: o próximo passo pula na tela e a lição mostra uma pergunta por vez com progresso no topo.',
    tradeoff: 'Em troca, a explicação da aula fica escondida e o caminho ocupa muito espaço vertical no celular.',
  },
  {
    id: 'terminal', name: 'Terminal', mark: 'Console com comandos e validador em log',
    best: 'Faz melhor a imersão em programação: navegar é digitar comandos e o validador responde em linhas de log como uma ferramenta real.',
    tradeoff: 'Em troca, a estética técnica pode afastar iniciantes e a fonte monoespaçada cansa em textos longos.',
  },
  {
    id: 'arcade', name: 'Arcade', mark: 'HUD neon com nível, combo e fases',
    best: 'Faz melhor a motivação de curto prazo: nível, combo e recompensa ficam visíveis o tempo todo.',
    tradeoff: 'Em troca, o visual carregado compete com o conteúdo e a fonte pixel só serve para números e títulos.',
  },
];
