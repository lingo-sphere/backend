// Verify canonical chat identity, moderation preservation and removal of account-level persistence.
require('ts-node').register({ transpileOnly: true, project: 'tsconfig.json' });
require('tsconfig-paths').register();
require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CommunityMemberService } = require('../apps/community-service/src/services/community-member.service');
const { CommunityMemberSchema } = require('../apps/community-service/src/schemas/community-member.schema');
const { ChatMessageSchema } = require('../apps/community-service/src/schemas/chat-message.schema');
const { UserGamificationSchema } = require('../apps/user-service/src/schemas/user-gamification.schema');

function setup(profile, member) {
  let created;
  const model = {
    findOne: () => ({ exec: async () => member }),
    create: async data => (created = data),
  };
  const discovery = { callService: async () => profile ? { profile } : null };
  return { service: new CommunityMemberService(model, discovery), created: () => created };
}

test('new members use profile identity without a numeric account level', async () => {
  const { service, created } = setup({ full_name: 'Student Name', avatar_url: 'avatars/student.png' }, null);
  const result = await service.checkEligibility('student', 'USER', 'email-prefix');
  assert.equal(result.is_eligible, true);
  assert.equal(created().user_name, 'Student Name');
  assert.equal(created().user_avatar, 'avatars/student.png');
  assert.equal(Object.hasOwn(created(), 'level'), false);
});

test('existing members refresh profile metadata while bans remain enforced', async () => {
  let saves = 0;
  const member = { user_name: 'old', user_avatar: 'old.png', is_banned: true, banned_reason: 'moderation', save: async () => { saves++; } };
  const { service } = setup({ full_name: 'Updated Name' }, member);
  const result = await service.checkEligibility('student');
  assert.equal(member.user_name, 'Updated Name');
  assert.equal(member.user_avatar, undefined);
  assert.equal(saves, 1);
  assert.equal(result.status, 'BANNED');
  assert.equal(result.is_eligible, false);
});

test('unavailable profiles do not replace known names or avatars', async () => {
  const member = { user_name: 'Known Name', user_avatar: 'known.png', save: async () => assert.fail('Identity must remain unchanged') };
  const { service } = setup(null, member);
  await service.checkEligibility('student');
  assert.equal(member.user_name, 'Known Name');
  assert.equal(member.user_avatar, 'known.png');
});

test('schemas no longer persist account-level defaults', () => {
  assert.equal(UserGamificationSchema.path('level'), undefined);
  assert.equal(CommunityMemberSchema.path('level'), undefined);
  assert.equal(ChatMessageSchema.path('sender_level'), undefined);
});
