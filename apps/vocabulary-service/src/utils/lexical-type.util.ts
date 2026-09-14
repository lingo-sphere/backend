/**
 * @file lexical-type.util.ts
 * @description Utility xác định loại lexical item từ word
 */

export enum LexicalType {
  WORD = 'word',
  PHRASE = 'phrase',
  PHRASAL_VERB = 'phrasal_verb',
  PREPOSITIONAL_VERB = 'prepositional_verb',
  COLLOCATION = 'collocation',
  IDIOM = 'idiom',
  FIXED_EXPRESSION = 'fixed_expression',
  FORMULAIC_EXPRESSION = 'formulaic_expression',
  COMPOUND = 'compound',
  PROVERB = 'proverb',
  ABBREVIATION = 'abbreviation',
}

export enum PhraseType {
  NOUN_PHRASE = 'noun_phrase',
  VERB_PHRASE = 'verb_phrase',
  ADJECTIVE_PHRASE = 'adjective_phrase',
  ADVERB_PHRASE = 'adverb_phrase',
  PREPOSITIONAL_PHRASE = 'prepositional_phrase',
  INFINITIVE_PHRASE = 'infinitive_phrase',
  GERUND_PHRASE = 'gerund_phrase',
  PARTICIPIAL_PHRASE = 'participial_phrase',
}

const KNOWN_PHRASAL_VERBS = new Set([
  'give up', 'look after', 'find out', 'carry out', 'put off',
  'set up', 'take over', 'turn down', 'break down', 'come up',
  'get up', 'wake up', 'pick up', 'drop off', 'bring up',
  'call back', 'come back', 'go back', 'turn on', 'turn off',
  'put up', 'stand up', 'sit down', 'lie down', 'hang up',
  'throw away', 'give in', 'hand in', 'take off', 'put on',
  'make up', 'turn up', 'show up', 'cut off', 'fill out',
  'carry on', 'keep on', 'come in', 'go out', 'run into',
  'point out', 'work out', 'deal with', 'count on', 'count on',
  'end up', 'fill in', 'get along', 'get away', 'get back',
  'get by', 'get in', 'get on', 'get out', 'get over',
  'give away', 'go ahead', 'go off', 'go on', 'go through',
  'grow up', 'hand out', 'hang on', 'have on', 'hold on',
  'join in', 'keep up', 'laugh at', 'lay off', 'let down',
]);

const KNOWN_IDIOMS = new Set([
  'break the ice', 'hit the nail on the head', 'piece of cake',
  'cost an arm and a leg', 'once in a blue moon', 'raining cats and dogs',
  'let the cat out of the bag', 'kill two birds with one stone',
  'the ball is in your court', 'under the weather', 'spill the beans',
  'beat around the bush', 'bite the bullet', 'cut to the chase',
  'add insult to injury', 'back to the drawing board',
  'bite off more than you can chew', 'break a leg', 'burn the midnight oil',
  'call it a day', 'easy as pie', 'face the music', 'fit as a fiddle',
  'get out of hand', 'go the extra mile', 'hang in there',
  'have a ball', 'have a bee in your bonnet', 'hit the books',
  'hit the sack', 'in hot water', 'it takes two to tango',
  'joke around', 'jump on the bandwagon', 'keep your chin up',
  'kill time', 'last straw', 'leave no stone unturned',
  'let the cat out of the bag', 'level the playing field',
  'like a fish out of water', 'long time no see', 'look before you leap',
  'make a long story short', 'make ends meet', 'miss the boat',
  'monkey business', 'more harm than good', 'neck and neck',
  'no pain no gain', 'off the hook', 'on the ball',
  'on the same page', 'on the tip of my tongue', 'once in a blue moon',
  'out of the blue', 'over the moon', 'play by ear',
  'play it safe', "pull someone's leg", 'push the envelope',
  'put all your eggs in one basket', 'put something on hold',
  'raise the bar', 'read between the lines', 'ring a bell',
  'rock the boat', 'run out of steam', 'see eye to eye',
  'shoot the breeze', 'sit on the fence', 'sleep on it',
  "slip someone's mind", 'so far so good', 'stab someone in the back',
  'stand your ground', "steal someone's thunder", 'take it easy',
  'take the bull by the horns', 'the best of both worlds',
  'the ins and outs', 'throw in the towel', 'tie the knot',
  'to get the ball rolling', 'under the weather', 'up in the air',
  'ups and downs', 'use your head', 'wait and see',
  'when pigs fly', 'win hands down', 'wreak havoc',
  "you can't judge a book by its cover", 'you never know',
]);

const KNOWN_FIXED_EXPRESSIONS = new Set([
  'by the way', 'in fact', 'of course', 'at least', 'for example',
  'as soon as possible', 'on the other hand', 'in addition to',
  'in order to', 'in spite of', 'due to', 'according to',
  'in terms of', 'with respect to', 'as well as', 'in general',
  'as a result', 'in conclusion', 'on the contrary', 'in advance',
  'all of a sudden', 'as a matter of fact', 'at first sight',
  'at hand', 'at heart', 'at odds with', 'at stake',
  'by all means', 'by and large', 'by chance', 'by dint of',
  'by far', 'by leaps and bounds', 'by means of', 'by no means',
  'by reason of', 'by the by', 'by the same token', 'by virtue of',
]);

const KNOWN_FORMULAIC = new Set([
  'i would like to', 'could you please', 'would you mind',
  'as far as i know', 'it depends on', "i'm afraid that",
  'to be honest', 'in my opinion', 'on the contrary',
  "i'm sorry to hear that", 'thank you for', 'how do you do',
  'pleased to meet you', 'long time no see', 'what brings you here',
  'i see your point', 'if i were you', 'for what it is worth',
  'not to mention', 'on the other hand', 'to make a long story short',
  'how about that', 'what do you think',
]);

export function detectLexicalType(word: string): LexicalType {
  const wordLower = word.toLowerCase().trim();

  if (!wordLower.includes(' ') && !wordLower.includes('-')) {
    return LexicalType.WORD;
  }

  if (KNOWN_PHRASAL_VERBS.has(wordLower)) {
    return LexicalType.PHRASAL_VERB;
  }

  if (KNOWN_IDIOMS.has(wordLower)) {
    return LexicalType.IDIOM;
  }

  if (KNOWN_FIXED_EXPRESSIONS.has(wordLower)) {
    return LexicalType.FIXED_EXPRESSION;
  }

  if (KNOWN_FORMULAIC.has(wordLower)) {
    return LexicalType.FORMULAIC_EXPRESSION;
  }

  return LexicalType.PHRASE;
}

export function detectPhraseType(word: string): PhraseType | null {
  const wordLower = word.toLowerCase().trim();

  if (!wordLower.includes(' ')) {
    return null;
  }

  const words = wordLower.split(/\s+/);
  const firstWord = words[0].toLowerCase();

  if (['a', 'an', 'the', 'some', 'any', 'every', 'no'].includes(firstWord)) {
    return PhraseType.NOUN_PHRASE;
  }

  if (['to', 'be', 'have', 'will', 'would', 'could', 'should', 'may', 'might', 'can'].includes(firstWord)) {
    return PhraseType.VERB_PHRASE;
  }

  return PhraseType.NOUN_PHRASE;
}

export function isCompoundWord(word: string): boolean {
  const wordLower = word.toLowerCase().trim();
  return wordLower.includes('-') && !wordLower.includes(' ');
}
