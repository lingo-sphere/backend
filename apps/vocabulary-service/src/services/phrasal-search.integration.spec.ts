import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, createConnection } from 'mongoose';
import * as path from 'path';
import { LexicalService } from './lexical.service';
import { VocabularySchema, VocabularyModel } from '../schemas/vocabulary.schema';

const { documentFor, entries, aliases, existingPatterns, normalize } = require(path.resolve(process.cwd(), '../../scripts/import-phrasal-verbs.cjs'));
const idioms = require(path.resolve(process.cwd(), '../../scripts/import-idioms.cjs'));

describe('phrasal verb lookup with object placeholders', () => {
  let server: MongoMemoryServer;
  let connection: Connection;
  let model: VocabularyModel;
  let service: LexicalService;

  beforeAll(async () => {
    server = await MongoMemoryServer.create({ binary: { version: '7.0.24' } });
    connection = await createConnection(server.getUri()).asPromise();
    model = connection.model('PhrasalSearchVocabulary', VocabularySchema) as VocabularyModel;
    const docs = entries.map(documentFor);
    await model.collection.insertMany([
      ...docs,
      ...idioms.entries.map(idioms.documentFor),
      ...existingPatterns.map(entry => ({ _id: `existing-${entry.word}`, w: entry.word, wl: entry.word,
        a: true, t: 'phrase', search_aliases: aliases(entry), usage_patterns: entry.patterns,
        m: [{ p: 'verb', d: 'nghĩa đã có', pri: true }] })),
      { _id: 'inactive', w: 'inactive', wl: 'inactive', a: false, search_aliases: ['put someone up to something'], m: [] },
      { _id: 'deleted', w: 'deleted', wl: 'deleted', a: true, isDeleted: true, search_aliases: ['put someone up to something'], m: [] },
    ]);
    service = new LexicalService(model, null, null, null);
  }, 60000);

  afterAll(async () => { await connection?.close(); await server?.stop(); });

  it('keeps canonical exact matches ahead of longer phrasal verbs', async () => {
    const result = await service.lookup('put up');
    expect(result.results[0].word).toBe('put up');
    expect(result.results.map(x => x.word)).toEqual(expect.arrayContaining(['put up to', 'put up with']));
    expect(new Set(result.results.map(x => x.word)).size).toBe(result.results.length);
  });

  it.each([
    'put someone up to something',
    'put somebody up to something',
    'put sb up to sth',
    'put me up to it',
    ' PUT   SOMEONE UP TO SOMETHING ',
  ])('resolves %s to the canonical headword', async query => {
    const result = await service.lookup(query);
    expect(result.results[0]).toMatchObject({ word: 'put up to', matchType: 'exact' });
    expect(result.results.every(x => !['inactive', 'deleted'].includes(x.word))).toBe(true);
  });

  it('supports an object between a different verb and particle', async () => {
    const result = await service.lookup('fill me in on this');
    expect(result.results[0].word).toBe('fill in on');
  });

  it('does not treat a hyphenated noun as its phrasal verb', () => {
    expect(normalize('make-up')).not.toBe(normalize('make up'));
    expect(normalize('stand-by')).not.toBe(normalize('stand by'));
    expect(normalize('  MAKE   UP ')).toBe('make up');
  });

  it('resolves a possessive idiom to its dictionary headword', async () => {
    const result = await service.lookup('pull my leg');
    expect(result.results[0].word).toBe("pull someone's leg");
  });

  it('normalizes typographic apostrophes in idiom queries', async () => {
    const result = await service.lookup('wear one’s heart on one’s sleeve');
    expect(result.results[0].word).toBe("wear one's heart on one's sleeve");
  });

  it('keeps repeated possessives consistent in search aliases', () => {
    const entry = idioms.entries.find(x => x.word === "wear one's heart on one's sleeve");
    expect(idioms.aliases(entry)).toContain('wear my heart on my sleeve');
    expect(idioms.aliases(entry)).not.toContain('wear my heart on your sleeve');
  });

  it('does not merge an idiom with a different phrasal verb via a shortcut', () => {
    const entry = idioms.entries.find(x => x.word === 'pull yourself together');
    expect(idioms.matchRows(entry, [{ _id: 'pull-together', wl: 'pull together' }], x => x.wl)).toEqual([]);
  });

  it('keeps a canonical phrasal verb ahead of an overlapping idiom alias', async () => {
    const result = await service.lookup('pull together');
    expect(result.results[0].word).toBe('pull together');
  });

  it('accepts a conventional article variant of an idiom', async () => {
    const result = await service.lookup('piece of cake');
    expect(result.results[0].word).toBe('a piece of cake');
  });

  it('prefers the more specific headword when usage patterns overlap', async () => {
    const result = await service.lookup('get along with someone');
    expect(result.results[0].word).toBe('get along with');
  });

  it('finds a separated-object pattern of a formerly missing hyphenated pair', async () => {
    const result = await service.lookup('make something up');
    expect(result.results[0].word).toBe('make up');
  });

  it('completes a partially entered usage pattern', async () => {
    const result = await service.lookup('put someone up');
    expect(result.results.map(x => x.word)).toContain('put up to');
  });

  it('supports aliases in the paginated dictionary search', async () => {
    const result = await service.list({ q: 'fill someone in on', view: 'full' });
    expect(result.data.map(x => x.word)).toContain('fill in on');
  });

  it('returns the usage pattern and translated example in word details', async () => {
    const detail = await service.findByWord('put somebody up to something');
    expect(detail.word).toBe('put up to');
    expect(detail.usage_patterns).toContain('put someone up to something');
    expect(detail.meanings[0].definition_vi).toContain('Cấu trúc: put someone up to something');
    expect(detail.meanings[0].examples[0].sentence_vi).toBe('Ai xúi bạn làm chuyện này?');
  });

  it('preserves literal query characters rather than interpreting regex operators', async () => {
    const result = await service.lookup('put [someone]');
    expect(result.results).toEqual([]);
  });
});
