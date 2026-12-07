// Xóa cấp bậc tài khoản và đồng bộ tên, avatar chat từ hồ sơ; sao lưu trường bị tác động trước khi cập nhật.
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { MongoClient } = require('mongodb');
const { EJSON } = require('bson');
require('dotenv').config({ quiet: true });

const backupDir = path.resolve(__dirname, '../../.tmp/account-level-removal-2026-12-07');
const apply = process.argv.includes('--apply');

function readPath(record, field) {
  let current = record;
  for (const key of field.split('.')) {
    if (current == null || !Object.prototype.hasOwnProperty.call(current, key)) return { exists: false };
    current = current[key];
  }
  return { exists: true, value: current };
}

async function main() {
  assert.ok(process.env.MONGODB_URI_USER && process.env.MONGODB_URI_COMMUNITY, 'Required database configuration missing');
  const clients = {};
  try {
    clients.user = await MongoClient.connect(process.env.MONGODB_URI_USER, { serverSelectionTimeoutMS: 15000 });
    clients.community = await MongoClient.connect(process.env.MONGODB_URI_COMMUNITY, { serverSelectionTimeoutMS: 15000 });
    const userDb = clients.user.db(), chatDb = clients.community.db();
    const profiles = await userDb.collection('user_profiles').find({}, { projection: { user_id: 1, full_name: 1, avatar_url: 1 } }).toArray();
    const profileMap = new Map(profiles.map(profile => [profile.user_id, profile]));
    const members = await chatDb.collection('community_members').find({}, { projection: { user_id: 1, user_name: 1, user_avatar: 1, level: 1 } }).toArray();
    const messages = await chatDb.collection('chat_messages').find({}, { projection: { sender_id: 1, sender_name: 1, sender_avatar: 1, sender_level: 1, 'reply_to.message_id': 1, 'reply_to.sender_name': 1, reactions: 1 } }).toArray();
    const messageSenders = new Map(messages.map(message => [String(message._id), message.sender_id]));
    const plan = [];
    const missingProfiles = new Set();
    function prepare(db, collection, record, updates, removals = [], guards = {}) {
      const set = {}, unset = {}, before = {};
      for (const [field, value] of Object.entries(updates)) {
        const old = readPath(record, field);
        if (old.value === value) continue;
        before[field] = old;
        if (value == null || value === '') {
          if (old.exists) unset[field] = '';
        } else set[field] = value;
      }
      for (const field of removals) {
        const old = readPath(record, field);
        if (old.exists) { before[field] = old; unset[field] = ''; }
      }
      if (Object.keys(set).length || Object.keys(unset).length) plan.push({ db, collection, id: record._id, set, unset, before, guards });
    }
    for (const row of await userDb.collection('user_gamifications').find({ level: { $exists: true } }, { projection: { level: 1 } }).toArray()) prepare('user', 'user_gamifications', row, {}, ['level']);
    for (const row of members) {
      const profile = profileMap.get(row.user_id);
      if (!profile?.full_name?.trim()) missingProfiles.add(row.user_id);
      prepare('community', 'community_members', row, profile?.full_name?.trim() ? { user_name: profile.full_name, user_avatar: profile.avatar_url } : {}, ['level']);
    }
    for (const row of messages) {
      const updates = {};
      const guards = {};
      const profile = profileMap.get(row.sender_id);
      if (profile?.full_name?.trim()) { updates.sender_name = profile.full_name; updates.sender_avatar = profile.avatar_url; }
      else missingProfiles.add(row.sender_id);
      const replyProfile = profileMap.get(messageSenders.get(String(row.reply_to?.message_id)));
      if (replyProfile?.full_name?.trim()) updates['reply_to.sender_name'] = replyProfile.full_name;
      for (const [i, reaction] of (row.reactions || []).entries()) for (const [j, person] of (reaction.users || []).entries()) {
        const personProfile = profileMap.get(person.user_id);
        if (!personProfile?.full_name?.trim()) continue;
        guards[`reactions.${i}.users.${j}.user_id`] = person.user_id;
        updates[`reactions.${i}.users.${j}.user_name`] = personProfile.full_name;
        updates[`reactions.${i}.users.${j}.user_avatar`] = personProfile.avatar_url;
      }
      prepare('community', 'chat_messages', row, updates, ['sender_level'], guards);
    }
    await fs.mkdir(backupDir, { recursive: true });
    const backupPath = path.join(backupDir, `${apply ? 'apply' : 'audit'}-${Date.now()}.json`);
    await fs.writeFile(backupPath, EJSON.stringify({ created_at: new Date(), applied: apply, plan }, null, 2), { flag: 'wx' });
    const summary = { profiles: profiles.length, members: members.length, messages: messages.length, planned_changes: plan.length, missing_profile_count: missingProfiles.size, modified: {}, conflicts: 0, backup: backupPath };
    if (apply) for (const item of plan) {
      const filter = { _id: item.id, ...item.guards };
      for (const [field, old] of Object.entries(item.before)) filter[field] = old.exists ? old.value : { $exists: false };
      const update = {};
      if (Object.keys(item.set).length) update.$set = item.set;
      if (Object.keys(item.unset).length) update.$unset = item.unset;
      const result = await clients[item.db].db().collection(item.collection).updateOne(filter, update);
      if (!result.matchedCount) summary.conflicts++;
      summary.modified[item.collection] = (summary.modified[item.collection] || 0) + result.modifiedCount;
    }
    summary.remaining_levels = {
      user_gamifications: await userDb.collection('user_gamifications').countDocuments({ level: { $exists: true } }),
      community_members: await chatDb.collection('community_members').countDocuments({ level: { $exists: true } }),
      chat_messages: await chatDb.collection('chat_messages').countDocuments({ sender_level: { $exists: true } }),
    };
    console.log(JSON.stringify(summary));
    if (apply) assert.equal(summary.conflicts, 0, 'Concurrent changes detected; rerun audit before applying again');
  } finally { await Promise.all(Object.values(clients).map(client => client.close())); }
}

main().catch(error => { console.error(JSON.stringify({ failed: true, type: error.name, message: error instanceof assert.AssertionError ? error.message : 'Database migration failed; no credentials logged' })); process.exitCode = 1; });
