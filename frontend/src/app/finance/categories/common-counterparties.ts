import { EntryKind } from './category';
import { wordsOf } from '../shared/name-matching';

// Lower case, without accents or punctuation. Leave out words that often mean something else, such as "nos" (also
// "in the") or "shell": a wrong category is worse than no suggestion.
const COMMON: Record<EntryKind, Record<string, string[]>> = {
  EXPENSE: {
    HOUSING: [
      ...['renda da casa', 'renda', 'condominio', 'credito habitacao', 'prestacao da casa'],
      ...['rent', 'mortgage', 'landlord', 'senhorio'],
      ...['ikea', 'leroy merlin', 'conforama', 'zara home'],
    ],
    EATING_OUT: [
      ...['restaurante', 'restaurant', 'cafe', 'cafetaria', 'pastelaria', 'pizzaria', 'pizzeria'],
      ...['pizza', 'sushi', 'tasca', 'churrasqueira', 'marisqueira', 'hamburgueria', 'takeaway'],
      ...['take away', 'coffee', 'padaria portuguesa', 'mcdonalds', 'burger king', 'kfc'],
      ...['pizza hut', 'telepizza', 'dominos', 'starbucks', 'nandos', 'costa coffee'],
      ...['uber eats', 'bolt food', 'glovo', 'just eat', 'deliveroo'],
    ],
    GROCERIES: [
      ...['supermercado', 'supermarket', 'mercearia', 'groceries', 'grocery', 'talho', 'peixaria'],
      ...['frutaria', 'continente', 'pingo doce', 'lidl', 'aldi', 'mercadona', 'auchan'],
      ...['intermarche', 'minipreco', 'meu super', 'makro', 'celeiro', 'carrefour', 'tesco'],
      ...['sainsburys', 'asda', 'waitrose', 'morrisons', 'whole foods'],
    ],
    BILLS: [
      ...['edp', 'endesa', 'iberdrola', 'goldenergy', 'galp energia', 'epal', 'aguas de', 'smas'],
      ...['eletricidade', 'electricity', 'conta da luz', 'conta da agua', 'conta do gas'],
      ...['water bill', 'gas bill', 'internet', 'vodafone', 'meo', 'nos comunicacoes', 'nowo'],
    ],
    LEISURE: [
      ...['cinema', 'cinemas', 'teatro', 'theatre', 'theater', 'museu', 'museum', 'concerto'],
      ...['netflix', 'spotify', 'disney', 'hbo', 'hbo max', 'prime video', 'youtube premium'],
      ...['steam', 'playstation', 'nintendo', 'xbox', 'fnac', 'bertrand', 'ticketline'],
    ],
    HEALTH: [
      ...['farmacia', 'pharmacy', 'parafarmacia', 'wells', 'hospital', 'clinica', 'clinic'],
      ...['dentista', 'dentist', 'medico', 'doctor', 'fisioterapia', 'oculista', 'optica'],
      ...['optician', 'cuf', 'lusiadas', 'joaquim chaves'],
    ],
    TRANSPORT: [
      ...[
        'uber',
        'bolt',
        'free now',
        'taxi',
        'metro',
        'carris',
        'fertagus',
        'comboio',
        'autocarro',
      ],
      ...['comboios de portugal', 'rede expressos', 'flixbus', 'train', 'trainline', 'bus'],
      ...['galp', 'repsol', 'cepsa', 'via verde', 'emel', 'estacionamento', 'parking'],
      ...['gasolina', 'gasoleo', 'combustivel', 'petrol', 'fuel'],
    ],
  },
  INCOME: {
    SALARY: [
      ...['ordenado', 'salario', 'vencimento', 'subsidio de ferias', 'subsidio de natal'],
      ...['salary', 'payroll', 'wages'],
    ],
    FREELANCE: [
      ...['trabalho extra', 'recibo verde', 'recibos verdes', 'freelance', 'freelancer'],
      ...['upwork', 'fiverr'],
    ],
    GIFTS: ['presente', 'prenda', 'aniversario', 'gift', 'birthday'],
  },
};

// Longest first, so "uber eats" is found before "uber".
const longestFirst = (kind: EntryKind) =>
  Object.entries(COMMON[kind])
    .flatMap(([starterKey, names]) => names.map((name) => ({ starterKey, name })))
    .sort((a, b) => b.name.length - a.name.length);

const NAMES = { EXPENSE: longestFirst('EXPENSE'), INCOME: longestFirst('INCOME') };

/** The key of the starter category for a common shop or word, found as whole words in the text. */
export function commonCategory(kind: EntryKind, text: string): string | undefined {
  const words = ` ${wordsOf(text)} `;
  return NAMES[kind].find(({ name }) => words.includes(` ${name} `))?.starterKey;
}
