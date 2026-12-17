/**
 * @file lookup-normalization.util.ts
 * @description Chuẩn hóa truy vấn tra từ điển: tách từ gốc (lemmatization), sở hữu cách,
 * từ viết tắt, chính tả Anh–Mỹ và từ ghép có gạch nối để tăng độ phủ tra từ trong Reading.
 */

const IRREGULAR_LEMMAS: Record<string, string[]> = {
  // Auxiliary & modal forms
  am: ['be'], is: ['be'], are: ['be'], was: ['be'], were: ['be'], been: ['be'], being: ['be'],
  has: ['have'], had: ['have'], having: ['have'],
  does: ['do'], did: ['do'], done: ['do'], doing: ['do'],
  cannot: ['can'], could: ['can'], would: ['will'], should: ['shall'], might: ['may'],
  these: ['this'], those: ['that'],
  // Contractions
  "don't": ['do'], "doesn't": ['do'], "didn't": ['do'],
  "can't": ['can'], "couldn't": ['can'], "won't": ['will'], "wouldn't": ['will'],
  "shouldn't": ['shall'], "mustn't": ['must'],
  "isn't": ['be'], "aren't": ['be'], "wasn't": ['be'], "weren't": ['be'],
  "haven't": ['have'], "hasn't": ['have'], "hadn't": ['have'],
  "it's": ['it'], "that's": ['that'], "there's": ['there'], "here's": ['here'],
  "we're": ['we'], "they're": ['they'], "you're": ['you'],
  "we've": ['we'], "they've": ['they'], "you've": ['you'], "i've": ['i'],
  "we'll": ['we'], "they'll": ['they'], "you'll": ['you'], "he'll": ['he'], "she'll": ['she'],
  "he's": ['he'], "she's": ['she'], "let's": ['let'],
  // Common irregular verbs
  went: ['go'], gone: ['go'],
  came: ['come'],
  saw: ['see'], seen: ['see'],
  took: ['take'], taken: ['take'],
  made: ['make'],
  gave: ['give'], given: ['give'],
  got: ['get'], gotten: ['get'],
  found: ['find'],
  told: ['tell'],
  said: ['say'],
  sent: ['send'],
  spent: ['spend'],
  built: ['build'],
  bought: ['buy'],
  brought: ['bring'],
  thought: ['think'],
  taught: ['teach'],
  caught: ['catch'],
  kept: ['keep'],
  left: ['leave'],
  felt: ['feel'],
  met: ['meet'],
  paid: ['pay'],
  held: ['hold'],
  stood: ['stand'],
  understood: ['understand'],
  wrote: ['write'], written: ['write'],
  spoke: ['speak'], spoken: ['speak'],
  broke: ['break'], broken: ['break'],
  chose: ['choose'], chosen: ['choose'],
  drove: ['drive'], driven: ['drive'],
  grew: ['grow'], grown: ['grow'],
  knew: ['know'], known: ['know'],
  ran: ['run'],
  began: ['begin'], begun: ['begin'],
  became: ['become'],
  sold: ['sell'],
  led: ['lead'],
  won: ['win'],
  lost: ['lose'],
  drew: ['draw'], drawn: ['draw'],
  flew: ['fly'], flown: ['fly'],
  shown: ['show'],
  heard: ['hear'],
  slept: ['sleep'],
  sat: ['sit'],
  fell: ['fall'], fallen: ['fall'],
  rose: ['rise'], risen: ['rise'],
  meant: ['mean'],
  dealt: ['deal'],
  sought: ['seek'],
  lit: ['light'],
  proven: ['prove'],
  withdrew: ['withdraw'], withdrawn: ['withdraw'],
  undertook: ['undertake'], undertaken: ['undertake'],
  overcame: ['overcome'],
  wore: ['wear'], worn: ['wear'],
  tore: ['tear'], torn: ['tear'],
  forgot: ['forget'], forgotten: ['forget'],
  hid: ['hide'], hidden: ['hide'],
  lay: ['lie'], lain: ['lie'],
  laid: ['lay'],
  lent: ['lend'],
  struck: ['strike'],
  stuck: ['stick'],
  hung: ['hang'],
  shook: ['shake'], shaken: ['shake'],
  sung: ['sing'], sang: ['sing'],
  swam: ['swim'], swum: ['swim'],
  drank: ['drink'], drunk: ['drink'],
  ate: ['eat'], eaten: ['eat'],
  rode: ['ride'], ridden: ['ride'],
  threw: ['throw'], thrown: ['throw'],
  blew: ['blow'], blown: ['blow'],
  froze: ['freeze'], frozen: ['freeze'],
  stole: ['steal'], stolen: ['steal'],
  woke: ['wake'], woken: ['wake'],
  // Irregular plurals & comparatives
  children: ['child'], men: ['man'], women: ['woman'], people: ['person'],
  feet: ['foot'], teeth: ['tooth'], mice: ['mouse'], geese: ['goose'],
  criteria: ['criterion'], phenomena: ['phenomenon'], indices: ['index'],
  analyses: ['analysis'], bases: ['basis'], crises: ['crisis'], theses: ['thesis'],
  better: ['good', 'well'], best: ['good', 'well'],
  worse: ['bad'], worst: ['bad'],
  more: ['much', 'many'], most: ['much', 'many'],
  less: ['little'], least: ['little'],
  further: ['far'], farther: ['far'], furthest: ['far'], farthest: ['far'],
  elder: ['old'], eldest: ['old'],
};

const EXACT_SPELLING_PAIRS: Record<string, string[]> = {
  harbor: ['harbour'], harbour: ['harbor'],
  behavioral: ['behavioural'], behavioural: ['behavioral'],
  colorful: ['colourful'], colourful: ['colorful'],
  color: ['colour'], colour: ['color'],
  favorite: ['favourite'], favourite: ['favorite'],
  neighbor: ['neighbour'], neighbour: ['neighbor'],
  labor: ['labour'], labour: ['labor'],
  honor: ['honour'], honour: ['honor'],
  flavor: ['flavour'], flavour: ['flavor'],
  humor: ['humour'], humour: ['humor'],
  fulfillment: ['fulfilment'], fulfilment: ['fulfillment'],
  enrollment: ['enrolment'], enrolment: ['enrollment'],
  canceled: ['cancelled', 'cancel'], cancelled: ['canceled', 'cancel'],
  traveling: ['travelling', 'travel'], travelling: ['traveling', 'travel'],
  traveled: ['travelled', 'travel'], travelled: ['traveled', 'travel'],
  labeling: ['labelling', 'label'], labelling: ['labeling', 'label'],
  labeled: ['labelled', 'label'], labelled: ['labeled', 'label'],
  modeling: ['modelling', 'model'], modelling: ['modeling', 'model'],
  modeled: ['modelled', 'model'], modelled: ['modeled', 'model'],
  program: ['programme'], programme: ['program'],
  catalog: ['catalogue'], catalogue: ['catalog'],
  dialog: ['dialogue'], dialogue: ['dialog'],
  check: ['cheque'], cheque: ['check'],
  defense: ['defence'], defence: ['defense'],
  offense: ['offence'], offence: ['offense'],
  license: ['licence'], licence: ['license'],
  practice: ['practise'], practise: ['practice'],
  gray: ['grey'], grey: ['gray'],
  tire: ['tyre'], tyre: ['tire'],
  center: ['centre'], centre: ['center'],
  meter: ['metre'], metre: ['meter'],
  millimeter: ['millimetre'], millimetre: ['millimeter'],
  kilometer: ['kilometre'], kilometre: ['kilometer'],
  theater: ['theatre'], theatre: ['theater'],
  fiber: ['fibre'], fibre: ['fiber'],
  liter: ['litre'], litre: ['liter'],
  cafe: ['café'], 'café': ['cafe'],
  resume: ['résumé'], 'résumé': ['resume'],
  naive: ['naïve'], 'naïve': ['naive'],
};

function addUnique(list: string[], value: string, original: string): void {
  const clean = value.trim().toLowerCase();
  if (clean.length >= 2 && clean !== original && !list.includes(clean)) {
    list.push(clean);
  }
}

function generateSpellingVariants(word: string): string[] {
  const variants: string[] = [];
  const push = (v: string) => {
    if (v && v !== word && v.length >= 2 && !variants.includes(v)) variants.push(v);
  };

  if (EXACT_SPELLING_PAIRS[word]) {
    EXACT_SPELLING_PAIRS[word].forEach(push);
  }

  // UK -ise / -isation / -iser / -ising / -ised / -isational <-> US -ize equivalents
  if (word.endsWith('isation')) push(word.slice(0, -7) + 'ization');
  if (word.endsWith('ization')) push(word.slice(0, -7) + 'isation');
  if (word.endsWith('isational')) push(word.slice(0, -9) + 'izational');
  if (word.endsWith('izational')) push(word.slice(0, -9) + 'isational');
  if (word.endsWith('iser')) push(word.slice(0, -4) + 'izer');
  if (word.endsWith('izer')) push(word.slice(0, -4) + 'iser');
  if (word.endsWith('ised')) push(word.slice(0, -4) + 'ized');
  if (word.endsWith('ized')) push(word.slice(0, -4) + 'ised');
  if (word.endsWith('ising')) push(word.slice(0, -5) + 'izing');
  if (word.endsWith('izing')) push(word.slice(0, -5) + 'ising');
  if (word.endsWith('ise') && word.length > 4) push(word.slice(0, -3) + 'ize');
  if (word.endsWith('ize') && word.length > 4) push(word.slice(0, -3) + 'ise');
  if (word.endsWith('ises') && word.length > 5) push(word.slice(0, -4) + 'izes');
  if (word.endsWith('izes') && word.length > 5) push(word.slice(0, -4) + 'ises');

  // US -or <-> UK -our for common patterns (e.g. harbors -> harbours, behavioral -> behavioural)
  if (word.includes('or')) {
    if (word.endsWith('or') && word.length > 4) push(word.slice(0, -2) + 'our');
    if (word.endsWith('oral') && word.length > 6) push(word.slice(0, -4) + 'oural');
    if (word.endsWith('orful') && word.length > 6) push(word.slice(0, -5) + 'ourful');
  }
  if (word.includes('our')) {
    if (word.endsWith('our') && word.length > 5) push(word.slice(0, -3) + 'or');
    if (word.endsWith('oural') && word.length > 7) push(word.slice(0, -5) + 'oral');
    if (word.endsWith('ourful') && word.length > 7) push(word.slice(0, -6) + 'orful');
  }

  // -er <-> -re (millimeter <-> millimetre)
  if (word.endsWith('meter') && word.length > 5) push(word.slice(0, -2) + 're');
  if (word.endsWith('metre') && word.length > 5) push(word.slice(0, -2) + 'er');

  // Strip diacritics (e.g., café -> cafe)
  const ascii = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (ascii !== word) push(ascii);

  return variants;
}

function generateInflectionCandidates(word: string): string[] {
  const cands: string[] = [];
  const push = (v: string) => {
    if (v && v !== word && v.length >= 2 && !cands.includes(v)) cands.push(v);
  };

  // 1. Irregulars first
  if (IRREGULAR_LEMMAS[word]) {
    IRREGULAR_LEMMAS[word].forEach(push);
  }

  // 2. Possessive 's / s'
  if (word.endsWith("'s") && word.length > 3) {
    const base = word.slice(0, -2);
    push(base);
    generateInflectionCandidates(base).forEach(push);
  } else if (word.endsWith("s'") && word.length > 3) {
    const base = word.slice(0, -1);
    push(base);
    generateInflectionCandidates(base).forEach(push);
  }

  // 3. Plurals & 3rd person singular
  // IMPORTANT: Check -s BEFORE -es and -ves so notes->note, uses->use, gives->give win!
  if (word.endsWith('ies') && word.length > 4) {
    push(word.slice(0, -3) + 'y');
  }
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 2) {
    const singular = word.slice(0, -1);
    push(singular);
    if (singular.endsWith('ing') && singular.length > 5) {
      push(singular.slice(0, -3));
      push(singular.slice(0, -3) + 'e');
    }
  }
  if (word.endsWith('es') && word.length > 3) {
    push(word.slice(0, -2));
  }
  if (word.endsWith('ves') && word.length > 4) {
    push(word.slice(0, -3) + 'fe');
    push(word.slice(0, -3) + 'f');
  }

  // 4. Past tense & past participles (-ied, -ed, -d)
  if (word.endsWith('ied') && word.length > 4) {
    push(word.slice(0, -3) + 'y');
  }
  if (word.endsWith('ed') && word.length > 3) {
    const stem1 = word.slice(0, -1); // agreed -> agree, scheduled -> schedule, shared -> share
    const stem2 = word.slice(0, -2); // booked -> book, confirmed -> confirm
    push(stem1);
    push(stem2);
    if (stem2.length > 2 && stem2[stem2.length - 1] === stem2[stem2.length - 2]) {
      push(stem2.slice(0, -1)); // submitted -> submit, planned -> plan
    }
  }

  // 5. Present participles & gerunds (-ing)
  if (word.endsWith('ing') && word.length > 4) {
    const stem = word.slice(0, -3);
    // Prefer stem + 'e' when stem is short (using -> use, not us!) or generally alongside stem
    if (stem.length <= 2) {
      push(stem + 'e');
      push(stem);
    } else {
      push(stem);
      push(stem + 'e');
    }
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1)); // running -> run, getting -> get
    }
    if (stem.endsWith('y')) {
      push(stem.slice(0, -1) + 'ie'); // lying -> lie
    }
  }

  // 6. Comparatives, superlatives & adverbs
  if (word.endsWith('ier') && word.length > 4) push(word.slice(0, -3) + 'y');
  if (word.endsWith('iest') && word.length > 5) push(word.slice(0, -4) + 'y');
  if (word.endsWith('er') && word.length > 4) {
    push(word.slice(0, -1));
    push(word.slice(0, -2));
    const s = word.slice(0, -2);
    if (s.length > 2 && s[s.length - 1] === s[s.length - 2]) push(s.slice(0, -1));
  }
  if (word.endsWith('est') && word.length > 5) {
    push(word.slice(0, -2));
    push(word.slice(0, -3));
    const s = word.slice(0, -3);
    if (s.length > 2 && s[s.length - 1] === s[s.length - 2]) push(s.slice(0, -1));
  }
  if (word.endsWith('ily') && word.length > 5) push(word.slice(0, -3) + 'y');
  if (word.endsWith('ly') && word.length > 4) {
    push(word.slice(0, -2));
    push(word.slice(0, -2) + 'e');
    if (word.endsWith('bly')) push(word.slice(0, -1) + 'e'); // simply -> simple, probably -> probable
  }

  return cands;
}

/**
 * Chuẩn hóa chuỗi tra từ cơ bản (bỏ khoảng trắng thừa, chuẩn hóa nháy đơn, bỏ dấu gạch nối đầu/cuối).
 */
export function normalizeLookupQuery(query: string): string {
  return query
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[-']+/, '')
    .replace(/[-]+$/, '')
    .replace(/\s+/g, ' ');
}

/**
 * Tạo danh sách ứng viên từ gốc / biến thể chính tả Anh–Mỹ / từ ghép theo thứ tự ưu tiên.
 */
export function generateLookupFallbackCandidates(normalizedQuery: string): string[] {
  if (!normalizedQuery || normalizedQuery.length < 2) return [];
  const results: string[] = [];

  // 1. Direct spelling variants (e.g., organiser -> organizer, harbor -> harbour)
  for (const v of generateSpellingVariants(normalizedQuery)) {
    addUnique(results, v, normalizedQuery);
  }

  // 2. Direct inflections / lemmas (e.g., agreed -> agree, confirms -> confirm, carries -> carry)
  const inflections = generateInflectionCandidates(normalizedQuery);
  for (const cand of inflections) {
    addUnique(results, cand, normalizedQuery);
  }

  // 3. Spelling variants of each inflection candidate (e.g., organising -> organise -> organize, organisations -> organization)
  for (const cand of inflections) {
    for (const v of generateSpellingVariants(cand)) {
      addUnique(results, v, normalizedQuery);
    }
  }

  // 4. Inflections of each direct spelling variant (e.g., digitises -> digitizes -> digitize)
  for (const v of generateSpellingVariants(normalizedQuery)) {
    for (const cand of generateInflectionCandidates(v)) {
      addUnique(results, cand, normalizedQuery);
    }
  }

  // 5. Hyphenated compounds (e.g., check-in -> check in / checkin, follow-ups -> follow-up / follow up)
  if (normalizedQuery.includes('-')) {
    const spaced = normalizedQuery.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    const joined = normalizedQuery.replace(/-/g, '');
    addUnique(results, spaced, normalizedQuery);
    addUnique(results, joined, normalizedQuery);
    const parts = normalizedQuery.split('-').filter(Boolean);
    if (parts.length === 2) {
      for (const tail of generateInflectionCandidates(parts[1])) {
        addUnique(results, `${parts[0]}-${tail}`, normalizedQuery);
        addUnique(results, `${parts[0]} ${tail}`, normalizedQuery);
        addUnique(results, `${parts[0]}${tail}`, normalizedQuery);
      }
    }
  }

  return results;
}
