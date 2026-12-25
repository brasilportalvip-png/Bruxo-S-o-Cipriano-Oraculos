/**
 * A mesa que o atendente vê e o que procurar no livro para cada peça que saiu.
 * Aqui só entram nomes e posições: o sentido de cada carta, odù, runa, hexagrama, signo ou número
 * vem do livro do Cérebro. Cristais e mesa radiônica, que o livro não traz como jogo, levam também
 * a leitura da casa.
 */
import { calcularNumerologia } from '../../src/oraculos/numerologyEngine.js';
import { ifaOdu } from '../../src/oraculos/ifaEngine.js';
import { mapaAstral, signoDe, type MapaAstral } from '../../src/oraculos/efemerides.js';
import type { Lugar } from '../../src/oraculos/lugar.js';
import type { OracleRawResult } from '../../src/types/spiritual.js';
import { chapterOf, oracleBookQuestions, type BookQuestion } from '../services/bookContextService.js';

export interface PessoaDaMesa {
  nome: string;
  /** AAAA-MM-DD */
  nascimento: string;
  hora?: string | null;
  lugar?: Lugar | null;
}
export interface MesaAberta { texto: string; perguntas: BookQuestion[] }

const doJogo = (raw: OracleRawResult) => oracleBookQuestions(raw, '');
/** Seção com o título que começa assim, dentro do capítulo. */
const secaoDe = (query: string, chapter: RegExp, start: RegExp, take: number): BookQuestion => ({ query, wholeSection: { chapter, start }, take });

/** Odùs do site → lugar na ordem de Ifá. */
const LUGAR_DO_ODU: Record<string, number> = {
  EJIOGBE: 0, OYEKU: 1, IWORI: 2, ODI: 3, IROSUN: 4, OWANRIN: 5, OBARA: 6, OKARAN: 7, OGUNDA: 8, OSA: 9,
  EKAN: 10, OLOGBON: 11, ETURA: 12, IRETE: 13, OSE: 14, OFUN: 15,
};
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

/** Quedas em português, como o livro escreve. */
const QUEDAS = ['', 'Okanran', 'Ejiokô', 'Etaogundá', 'Irossun', 'Oxé', 'Obará', 'Odi', 'Ejionilé', 'Ossá', 'Ofun', 'Owarin', 'Ejilaxeborá', 'Ejiologbon', 'Iká', 'Obeogundá', 'Aláfia'];

function tarot(r: any): MesaAberta {
  const t = r.tarot;
  const casas: Array<[string, any]> = [
    ['A raiz da questão', t.passado], ['A força que atua agora', t.presente], ['O desfecho indicado', t.tendencia],
    ['O obstáculo', t.obstaculo], ['O conselho', t.conselho], ['A energia oculta', t.energiaOculta],
  ];
  const cartas = casas.filter(([, c]) => c?.nome);
  return {
    texto: cartas.map(([casa, c]) => `- ${casa}: ${c.nome}`).join('\n'),
    perguntas: doJogo({ tarotSpread: cartas.map(([, c]) => ({ card: { name: c.nome } })) }),
  };
}

const CASAS_CIGANAS: Record<string, string> = {
  energiaCentral: 'A energia central', passado: 'A raiz da questão', presente: 'O que atua agora', tendencia: 'O desfecho indicado',
  obstaculo: 'O obstáculo', caminho: 'O caminho favorável', conselho: 'O conselho',
};
function baralhoCigano(r: any): MesaAberta {
  const casas = Object.entries(r.leitura as Record<string, any>).filter(([, p]) => p?.carta?.nome);
  return {
    texto: casas.map(([id, p]) => `- ${CASAS_CIGANAS[id] || p.titulo}: carta ${p.carta.numero}, ${p.carta.nome}`).join('\n'),
    perguntas: [
      // Cada carta pelo número na tabela das 36, e o capítulo dos sentidos ampliados inteiro.
      ...casas.map(([, p]): BookQuestion => {
        const { numero, nome } = p.carta;
        const nomes = nome === 'As Estrelas' ? [nome, 'A Estrela'] : [nome];
        return {
          query: `${numero} ${nomes.join(' ')} As 36 cartas nome brasileiro original carta comum principal`,
          names: nomes, line: new RegExp(`^•?\\s*${numero}\\s+(—\\s*)?(O|A|Os|As)\\s`), topic: /^as 36 cartas/i, take: 1,
        };
      }),
      chapterOf('Os sentidos ampliados de cada carta Trevo sorte breve Chicote briga discussão Pássaros conversas fofocas Anel compromisso', /^Os sentidos ampliados/i, 10),
      chapterOf('prazos aproximados Cavaleiro poucos dias Pássaros dias Foice de repente Árvore anos Montanha Âncora demora Estrela à noite', /^O tempo pelas cartas/i, 1),
    ],
  };
}

const CASAS_DAS_RUNAS: Record<string, string> = { origem: 'A raiz da situação', presente: 'O que atua agora', tendencia: 'O desfecho indicado' };
function runas(r: any): MesaAberta {
  const casas = Object.entries(r.leitura as Record<string, any>).filter(([, p]) => p?.runa?.nome);
  return {
    texto: casas.map(([id, p]) => `- ${CASAS_DAS_RUNAS[id] || p.titulo}: runa ${p.runa.nome} (${p.runa.simbolo})${p.invertida ? ', invertida' : ''}`).join('\n'),
    perguntas: [
      ...casas.map(([, p]): BookQuestion => ({
        query: `runa Nº: ${p.runa.numero} ${p.runa.simbolo} ${p.runa.nome} tradução real sentido oracular`,
        names: [p.runa.nome],
        line: new RegExp(`Nº: ${p.runa.numero} — Runa`),
        topic: /24 runas do futhark/i,
        take: 1,
      })),
      chapterOf('poemas rúnicos Fehu Ūr Þurs Ós Rád Cén riqueza auroque espinho cavalgada tocha', /^O que dizem os poemas r[uú]nicos/i, 2),
      ...(casas.some(([, p]) => p.invertida) ? [chapterOf('A runa invertida merkstave', /^A runa invertida/i, 1)] : []),
    ],
  };
}

function quedas(lista: Array<[string, number]>): MesaAberta {
  const vistas = new Set<number>();
  const perguntas = lista.flatMap(([, n]) => (vistas.has(n) ? [] : (vistas.add(n), doJogo({ buzios: { openCount: n, oduName: QUEDAS[n] } }))));
  return {
    texto: [
      ...lista.map(([casa, n]) => `- ${casa}: ${n} ${n === 1 ? 'búzio aberto' : 'búzios abertos'}, odù ${QUEDAS[n]}`),
      ...(new Set(lista.map(([, n]) => n)).size < lista.length ? ['O odù que se repetiu na mesa reforça o recado.'] : []),
    ].join('\n'),
    perguntas: [...perguntas, chapterOf('A leitura das caídas juntas primeiro odu principal segundo completa', /^A leitura das ca[ií]das juntas/i, 1)],
  };
}
const buzios = (r: any) => quedas([['Caída principal', r.buzios.principal.queda], ['Caída que completa', r.buzios.complementar.queda], ['O que pede cuidado', r.buzios.alerta.queda]]);

function ifa(r: any): MesaAberta {
  const casas: Array<[string, any]> = [['Odù principal', r.odu.principal], ['Odù que completa', r.odu.complementar], ['O que pede cuidado', r.odu.sombra]];
  const nomes = casas.map(([casa, o]) => [casa, ifaOdu(LUGAR_DO_ODU[semAcento(o.nome)], LUGAR_DO_ODU[semAcento(o.nome)])] as const);
  return { texto: nomes.map(([casa, o]) => `- ${casa}: ${o.name}`).join('\n'), perguntas: nomes.flatMap(([, o]) => doJogo({ ifa: o })) };
}

function iChing(r: any): MesaAberta {
  const lado = (h: any) => {
    const [above, below] = String(h.estrutura).split(' sobre ');
    return { number: h.numero, name: h.nome, above, below };
  };
  const mutaveis: number[] = r.linhasMutaveis.map((l: any) => l.posicao);
  const segundo = mutaveis.length ? lado(r.hexagramaTransformado) : null;
  const h = lado(r.hexagramaPrincipal);
  return {
    texto: [
      `- Hexagrama: ${h.number}, ${h.name} (${h.above} sobre ${h.below})`,
      ...(segundo
        ? [`- Linhas em mutação, contadas de baixo para cima: ${mutaveis.join(', ')}. Valem as frases destas linhas do hexagrama ${h.number}.`, `- Caminha para o hexagrama ${segundo.number}, ${segundo.name}`]
        : ['- Nenhuma linha em mutação: a situação está firme e vale o hexagrama inteiro.']),
    ].join('\n'),
    perguntas: doJogo({ moedas: { hexagram: h, second: segundo, changing: mutaveis } }).filter((q) => !/três moedas/.test(q.query)),
  };
}

function saoCipriano(r: any): MesaAberta {
  const combinacoes = (r.combinacoes as any[]) || [];
  return {
    texto: [
      `Jogo: ${r.metodo.nome}. As cartas se leem na ordem, formando frase.`,
      ...r.leitura.map((l: any) => `- ${l.titulo}: ${l.carta.nome}, que diz "${l.significado.original}"`),
      `Frase da mesa: ${r.fraseAoEstiloDoLivro}`,
      ...combinacoes.map((c) => `Combinação que o livro ensina: ${c.original}`),
    ].join('\n'),
    perguntas: r.sistema === 'cruzada'
      ? [chapterOf('A cartomancia cruzada usada por São Cipriano baralho de 40 cartas figuras exemplos', /^A cartomancia cruzada/i, 5)]
      : [
          chapterOf('Capítulo VIII o sistema de deitar as cartas de São Cipriano ouros espadas copas paus', /^Cap[ií]tulo VIII: o sistema de deitar/i, 4),
          secaoDe('Poderes ocultos V As cartas tal qual as deitava São Cipriano', /^Poderes ocultos/i, /^V\. As cartas/i, 2),
        ],
  };
}

function cristais(r: any): MesaAberta {
  const casas = Object.values(r.leitura as Record<string, any>).filter((p) => p?.cristal?.nome);
  return {
    texto: casas.map((p) => `- ${p.titulo}: ${p.cristal.nome} (${p.cristal.cor}). Leitura da casa: ${p.cristal.significado} Pede: ${p.cristal.conselho}`).join('\n'),
    perguntas: [
      chapterOf('Os cristais e os signos pedra principal o que ela faz', /^Os cristais e os signos/i, 3),
      chapterOf('Os cristais dos elementais fogo água terra ar como energizar', /^Os cristais dos elementais/i, 2),
      chapterOf('As correspondências mágicas dos perfumes cores pedras e metais', /^As correspond[eê]ncias m[aá]gicas dos perfumes/i, 2),
      chapterOf('A magia das pedras e dos cristais', /^A MAGIA DAS PEDRAS E DOS CRISTAIS/i, 1),
      chapterOf('O primeiro cristal limpeza energização', /^O primeiro cristal/i, 1),
      chapterOf('Como programar um cristal usos diversos', /^Como programar um cristal/i, 2),
    ],
  };
}

function mesaRadionica(r: any): MesaAberta {
  const campos = Object.values(r.campos as Record<string, any>).filter((c) => c?.nome);
  return {
    texto: campos
      .map((c) => `- ${c.nome}: ${c.percentual} de 100. ${c.indicadorPrincipal.nome}: ${c.indicadorPrincipal.descricao}${c.indicadorComplementar ? ` Junto: ${c.indicadorComplementar.nome}.` : ''} Pede: ${c.indicadorPrincipal.conselho}`)
      .join('\n'),
    perguntas: [
      chapterOf('Os chakras sete centros de energia', /^Os chakras/i, 1),
      chapterOf('A aura', /^A aura$/i, 1),
      chapterOf('A radiestesia pêndulo', /^A radiestesia/i, 1),
      chapterOf('O pêndulo radiestesia como se usa os costumes', /^O p[eê]ndulo \(radiestesia\)/i, 4),
      secaoDe('A magia negra e o ataque das trevas os recursos contra o ataque', /^A magia negra e o ataque/i, /^(Os recursos contra|M[eé]todo E)/i, 2),
      chapterOf('A magia das cores', /^A MAGIA DAS CORES/i, 2),
    ],
  };
}

const posicaoEmTexto = (p: MapaAstral['posicoes'][number], casa?: number) => `- ${p.astro} em ${p.signo}${p.retrogrado ? ', retrógrado' : ''}${casa ? `, casa ${casa}` : ''}`;
function astrologia(p: PessoaDaMesa): MesaAberta {
  const m = mapaAstral(p.nascimento, p.hora, p.lugar);
  const signo = (a: string) => m.posicoes.find((x) => x.astro === a)!.signo;
  const luaCerta = m.horaConhecida || m.luaPossivel.length < 2;
  const ascendente = m.casas ? signoDe(m.casas.ascendente).signo : null;
  const noSigno = (corpo: string, s: string): BookQuestion => ({
    query: `${corpo} em ${s} como sente o que a acalma signo Sol Ascendente`, names: [s], topic: /lua e o ascendente|lua em cada signo|lua nos signos/i, take: 1,
  });
  const outros = [...new Set(m.posicoes.filter((x) => ['Mercúrio', 'Vênus', 'Marte', 'Júpiter', 'Saturno'].includes(x.astro)).map((x) => x.signo))];
  const perguntas = [
    ...[signo('Sol'), ...outros].flatMap((sunSign) => doJogo({ astrology: { sunSign } })),
    ...(luaCerta ? [noSigno('Lua', signo('Lua'))] : []),
    ...(ascendente ? [noSigno('Ascendente', ascendente), chapterOf('As doze casas nome tradicional assuntos', /^As doze casas/i, 2)] : []),
    chapterOf('Os aspectos ângulo natureza sentido conjunção trígono quadratura', /^Os aspectos/i, 1),
  ];
  const vistas = new Set<string>();
  return {
    texto: [
      ...m.posicoes.filter((x) => luaCerta || x.astro !== 'Lua').map((x) => posicaoEmTexto(x, m.casas?.casaDoAstro[x.astro])),
      ...(luaCerta ? [] : [`- Lua: naquele dia ela passou por ${m.luaPossivel.join(' e ')}; só a hora de nascimento diz em qual estava. Não escolha um dos dois.`]),
      ascendente ? `- Ascendente em ${ascendente} (nascimento em ${p.lugar!.nome} - ${p.lugar!.uf})` : `- Ascendente e casas: falta ${[m.horaConhecida ? '' : 'a hora', p.lugar ? '' : 'a cidade e o estado'].filter(Boolean).join(' e ')} de nascimento. Peça isso com carinho e não diga nenhum Ascendente.`,
      `- Elemento mais forte: ${m.elementoDominante}; mais fraco: ${m.elementoFraco}`,
      ...(m.aspectos.length ? [`- Aspectos: ${m.aspectos.slice(0, 6).map((a) => `${a.a} em ${a.tipo} com ${a.b}`).join('; ')}`] : []),
    ].join('\n'),
    perguntas: perguntas.filter((q) => !vistas.has(q.query) && vistas.add(q.query)),
  };
}

function numerologia(p: PessoaDaMesa, anoCorrente: number): MesaAberta {
  const n = calcularNumerologia(p.nome, p.nascimento, anoCorrente);
  return {
    texto: [
      `- Destino (Caminho de Vida): ${n.destino}`, `- Expressão: ${n.expressao}`, `- Motivação (Alma): ${n.motivacao}`, `- Impressão (Personalidade): ${n.impressao}`,
      `- Dia de nascimento: ${n.diaDeNascimento}`, `- Maturidade: ${n.maturidade}`,
      `- Lições cármicas: ${n.licoes.join(', ') || 'nenhuma, todos os números estão no nome'}`,
      `- Dívidas cármicas: ${n.dividas.join(', ') || 'nenhuma'}`,
      `- Ano pessoal em ${anoCorrente}: ${n.anoPessoal}`,
      `- Desafios: ${n.desafios.join(', ')}`,
    ].join('\n'),
    perguntas: doJogo({ numerology: { lifePathNumber: n.destino } }),
  };
}

const JOGOS: Record<string, (r: any) => MesaAberta> = {
  tarot, 'baralho-cigano': baralhoCigano, runas, buzios, ifa, 'i-ching': iChing, 'sao-cipriano': saoCipriano, cristais, 'mesa-radionica': mesaRadionica,
};

/** Monta a mesa de uma pessoa: o que saiu e as perguntas ao livro sobre cada peça. */
export function abrirMesa(oraculo: string, resultado: unknown, pessoa: PessoaDaMesa, anoCorrente: number): MesaAberta {
  if (oraculo === 'astrologia') return astrologia(pessoa);
  if (oraculo === 'numerologia') return numerologia(pessoa, anoCorrente);
  const jogo = JOGOS[oraculo];
  if (!jogo || !resultado) throw new Error(`MESA_NAO_ABRIU: ${oraculo}`);
  return jogo(resultado);
}
