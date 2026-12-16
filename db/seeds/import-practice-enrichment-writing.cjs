'use strict';

// Controlled insert-only import for the completed writing package.
// Default: read-only plan. Applying requires explicit database confirmation.
// Rollback retires only this run's new tasks as DRAFT, preserving IDs/history.
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { EJSON } = require('bson');
const assert = require('node:assert/strict');
const option = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const scratch = path.resolve(option('scratch') || 'C:/Users/84347/.gemini/antigravity/brain/c54d3694-d301-4af3-8cb5-6d39e313df9d/scratch');
const apply = process.argv.includes('--apply');
const rollback = option('rollback');
const runId = crypto.randomUUID();
const countWords = value => value.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length || 0;

async function main() {
  let uri;
  for await (const line of readline.createInterface({ input: fs.createReadStream(path.resolve(__dirname, '../../.env')), crlfDelay: Infinity })) {
    const match = line.match(/^\s*MONGODB_URI_PRACTICE\s*=\s*(.*)$/);
    if (match) uri = match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  assert.ok(uri, 'Practice database configuration is missing');
  const connection = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 12000, appName: 'reviewed-writing-enrichment' }).asPromise();
  try {
    const db = connection.db, collection = db.collection('writing_exercises');
    if (apply || rollback) assert.equal(option('confirm-database'), db.databaseName, 'Specify the exact approved database name before any write');
    if (rollback) {
      const backup = EJSON.parse(fs.readFileSync(path.resolve(rollback), 'utf8'));
      assert.equal(backup.database, db.databaseName, 'Backup database mismatch');
      assert.equal(backup.operation, 'insert-only-writing-enrichment');
      const result = await collection.updateMany({ seed_import_run_id: backup.runId, seed_key: { $in: backup.insertSeedKeys } }, { $set: { status: 'DRAFT', updated_at: new Date(), seed_import_rolled_back_at: new Date() } });
      console.log(JSON.stringify({ rolledBackToDraft: result.modifiedCount, userHistoryDeleted: false }));
      return;
    }
    const rows = JSON.parse(fs.readFileSync(path.join(scratch, 'generated/writing_all.json'), 'utf8'));
    assert.ok(rows.length > 0, 'Writing package is empty');
    assert.equal(new Set(rows.map(row => row.seed_key)).size, rows.length, 'Duplicate seed keys');
    const keys = rows.map(row => row.seed_key);
    const existing = await collection.find({ seed_key: { $in: keys } }).toArray();
    const alreadyPresent = new Set(existing.map(row => row.seed_key));
    const candidates = rows.filter(row => !alreadyPresent.has(row.seed_key));
    const [contextRows, grammarRows] = await Promise.all([
      db.collection('practice_contexts').find({ isDeleted: { $ne: true }, status: 'ACTIVE' }).project({ code: 1 }).toArray(),
      db.collection('grammar_knowledge').find({ isDeleted: { $ne: true }, status: 'ACTIVE' }).project({ code: 1 }).toArray(),
    ]);
    const contexts = new Map(contextRows.map(row => [String(row._id), row.code]));
    const grammarIds = new Set(grammarRows.map(row => String(row._id)));
    require('ts-node').register({ transpileOnly: true });
    require('tsconfig-paths/register');
    const { WritingExerciseSchema } = require('../../apps/practice-service/src/modules/core/schemas/writing-exercise.schema.ts');
    const Model = mongoose.models.EnrichmentWritingSchemaCheck || mongoose.model('EnrichmentWritingSchemaCheck', WritingExerciseSchema);
    const documents = candidates.map(row => {
      assert.equal(contexts.get(row.context_id), row.context_code, `Live context mismatch: ${row.seed_key}`);
      assert.ok(grammarIds.has(row.grammar_knowledge_id), `Live grammar mismatch: ${row.seed_key}`);
      assert.ok(countWords(row.reference_answer) >= row.min_words && countWords(row.reference_answer) <= row.max_words, `Sample answer length: ${row.seed_key}`);
      assert.ok(row.grading_standard === 'TOEIC' || Object.values(row.rubric).reduce((sum, weight) => sum + weight, 0) === 100, `Rubric: ${row.seed_key}`);
      const { context_code, seed_key, ...content } = row;
      const document = new Model({ ...content, domain: 'WRITING', status: 'PUBLISHED', revision: 0, isDeleted: false, total_attempts: 0, avg_score: 0 });
      const error = document.validateSync();
      assert.ok(!error, `Schema validation failed for ${seed_key}`);
      const now = new Date();
      return { ...document.toObject(), seed_key, seed_batch_id: 'lingosphere-enrichment-2026-12', seed_import_run_id: runId, created_at: now, updated_at: now };
    });
    console.log(JSON.stringify({ mode: apply ? 'APPLY' : 'DRY_RUN', database: db.databaseName, prepared: rows.length, insert: documents.length, leaveExistingUntouched: existing.length, schemaAndLiveReferences: 'PASS' }));
    if (!apply || documents.length === 0) return;
    const backupDirectory = path.resolve(option('backup-directory') || path.join(scratch, 'backups', 'writing-import'));
    fs.mkdirSync(backupDirectory, { recursive: true });
    const backupPath = path.join(backupDirectory, `writing-${runId}.json`);
    fs.writeFileSync(backupPath, EJSON.stringify({ operation: 'insert-only-writing-enrichment', database: db.databaseName, runId, insertSeedKeys: documents.map(document => document.seed_key), existing }, { relaxed: false }), { flag: 'wx' });
    // Guarded upsert prevents a rerun from resetting any existing content/statistics.
    const result = await collection.bulkWrite(documents.map(document => ({ updateOne: { filter: { seed_key: document.seed_key }, update: { $setOnInsert: document }, upsert: true } })), { ordered: true });
    console.log(JSON.stringify({ inserted: result.upsertedCount, overwritten: result.modifiedCount, backup: backupPath, rollbackMode: 'DRAFT preserves user history and identifiers' }));
  } finally { await connection.close(); }
}

main().catch(error => { console.error(error instanceof assert.AssertionError ? error.message : 'Import failed; inspect target state before retrying. Credentials are not printed.'); process.exitCode = 1; });
