import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Collection, Events, PermissionFlagsBits } from 'discord.js';
import { renderGuideCanvas } from '../src/canvas.js';
import { commandData, configureInquiry, guideComponents, refreshInquiryGuide, showHelp } from '../src/commands.js';
import { GuildStore } from '../src/store.js';
import { createGuildCreateHandler, registerGuildCreateSync } from '../src/sync.js';
import { closeTicket, createTicket, showCloseModal } from '../src/tickets.js';

test('설정된 서버에 새로 들어가면 슬래시 명령어를 동기화한다', async () => {
  const synced = [];
  const handler = createGuildCreateHandler({
    guildIds: ['guild-a'],
    syncGuild: async (guildId) => synced.push(guildId),
  });

  await handler({ id: 'guild-a' });
  await handler({ id: 'guild-b' });

  assert.deepEqual(synced, ['guild-a']);
});

test('신규 서버 동기화 핸들러를 길드 입장 이벤트에 연결한다', async () => {
  const listeners = [];
  const synced = [];
  const client = { on: (event, handler) => listeners.push({ event, handler }) };

  registerGuildCreateSync(client, {
    guildIds: ['guild-a'],
    syncGuild: async (guildId) => synced.push(guildId),
  });
  await listeners[0].handler({ id: 'guild-a' });

  assert.equal(listeners[0].event, Events.GuildCreate);
  assert.deepEqual(synced, ['guild-a']);
});

test('문의 안내는 네 종류 버튼과 PNG Canvas를 만든다', () => {
  const buttons = guideComponents()[0].components.map(({ data }) => ({ label: data.label, emoji: data.emoji.name }));
  const image = renderGuideCanvas();

  assert.deepEqual(buttons, [
    { label: '시설관리부', emoji: '🛠️' },
    { label: '생활지도부', emoji: '⏰' },
    { label: '학습관리부', emoji: '💻' },
    { label: '기타', emoji: '🎸' },
  ]);
  assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(image.length > 20_000);
});

test('문의설정은 안내 채널과 문의 및 완료 카테고리, 선택 담당 역할을 받는다', () => {
  const command = commandData()[0].toJSON();

  assert.equal(command.default_member_permissions, String(PermissionFlagsBits.Administrator));
  assert.deepEqual(command.options.map(({ name }) => name), [
    '안내채널', '시설카테고리', '생활카테고리', '학습카테고리', '기타카테고리', '완료카테고리', '시설역할', '생활역할', '학습역할',
  ]);
  assert.ok(command.options.slice(0, 6).every(({ required }) => required));
  assert.ok(command.options.slice(6).every(({ required }) => !required));
});

test('문의설정은 선택한 안내 채널에서만 실행한다', async () => {
  const replies = [];
  const guideChannel = { id: 'guide-a', toString: () => '<#guide-a>' };
  const store = { get: async () => assert.fail('settings should not be read') };
  const interaction = {
    guildId: 'guild-a', channelId: 'other-channel',
    memberPermissions: { has: () => true },
    options: { getChannel: () => guideChannel },
    reply: async (payload) => replies.push(payload),
  };

  await configureInquiry(store, interaction);

  assert.match(replies[0].content, /<#guide-a>/);
});

test('문의설정은 선택한 담당 역할만 서버 설정에 저장한다', async () => {
  let saved;
  const guideChannel = {
    id: 'guide-a',
    messages: { fetch: async () => null },
    send: async () => ({ id: 'guide-message' }),
  };
  const channelIds = {
    안내채널: 'guide-a', 시설카테고리: 'facility-a', 생활카테고리: 'life-a',
    학습카테고리: 'study-a', 기타카테고리: 'other-a', 완료카테고리: 'completed-a',
  };
  const roleIds = { 시설역할: 'facility-role', 학습역할: 'study-role' };
  const store = {
    get: async () => null,
    set: async (guildId, settings) => { saved = { guildId, settings }; },
  };
  const interaction = {
    guildId: 'guild-a', channelId: 'guide-a',
    memberPermissions: { has: () => true },
    options: {
      getChannel: (name) => name === '안내채널' ? guideChannel : { id: channelIds[name] },
      getRole: (name) => roleIds[name] ? { id: roleIds[name] } : null,
    },
    reply: async () => {},
  };

  await configureInquiry(store, interaction);

  assert.equal(saved.guildId, 'guild-a');
  assert.deepEqual(saved.settings.roles, { facility: 'facility-role', life: null, study: 'study-role' });
});

test('티켓 닫기 명령어는 관리자만 사용할 수 있고 사유를 받는다', () => {
  const command = commandData().find(({ name }) => name === '티켓-닫기').toJSON();

  assert.equal(command.default_member_permissions, String(PermissionFlagsBits.Administrator));
  assert.deepEqual(command.options.map(({ name }) => name), ['사유']);
  assert.ok(command.options[0].required);
});

test('봇이 다시 켜지면 기존 안내 메시지의 버튼을 갱신한다', async () => {
  const edits = [];
  const message = { edit: async (payload) => edits.push(payload) };
  const client = {
    guilds: { fetch: async () => ({ channels: { fetch: async () => ({ messages: { fetch: async () => message } }) } }) },
  };
  const store = { get: async () => ({ guideChannelId: 'guide-a', guideMessageId: 'message-a' }) };

  await refreshInquiryGuide(store, client, 'guild-a');

  assert.equal(edits.length, 1);
  assert.equal(edits[0].components[0].components[0].data.emoji.name, '🛠️');
});

test('도움말은 설정된 문의 채널로 안내한다', async () => {
  const replies = [];
  const interaction = { guildId: 'guild-a', reply: async (payload) => replies.push(payload) };
  const store = { get: async () => ({ guideChannelId: 'guide-a' }) };

  await showHelp(store, interaction);

  assert.equal(replies[0].content, '<#guide-a>에 있는 문의 버튼을 눌러주세요.');
});

test('서버 설정은 분리해 저장하고 추방된 서버만 삭제한다', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'neru-store-'));
  const store = new GuildStore(directory);
  try {
    await store.set('guild-a', { guideChannelId: 'channel-a' });
    await store.set('guild-b', { guideChannelId: 'channel-b' });
    await store.remove('guild-a');

    assert.equal(await store.get('guild-a'), null);
    assert.deepEqual(await store.get('guild-b'), { guideChannelId: 'channel-b' });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('문의 버튼은 신청자만 허용된 카테고리 채널을 만든다', async () => {
  const created = [];
  const sent = [];
  const replies = [];
  const channel = { id: 'ticket-a', toString: () => '<#ticket-a>', send: async (payload) => sent.push(payload) };
  const interaction = {
    customId: 'ticket:create:facility', guildId: 'guild-a',
    user: { id: 'user-a', username: 'student' },
    member: { displayName: '서버 학생' },
    client: { user: { id: 'bot-a' } },
    guild: {
      roles: { everyone: { id: 'everyone-a' } },
      channels: {
        cache: new Collection(),
        create: async (payload) => { created.push(payload); return channel; },
      },
    },
    fields: { getTextInputValue: (key) => key === 'subject' ? '세탁기 문의' : '작동하지 않습니다.' },
    deferReply: async () => {},
    editReply: async (payload) => replies.push(payload),
  };
  const store = { get: async () => ({ categories: { facility: 'category-a' } }) };

  await createTicket(store, interaction);

  assert.equal(created[0].name, '시설-서버-학생');
  assert.equal(created[0].parent, 'category-a');
  assert.equal(created[0].topic, 'neru-ticket:user-a:facility');
  assert.deepEqual(created[0].permissionOverwrites.map(({ id }) => id), ['everyone-a', 'user-a', 'bot-a']);
  assert.equal(sent[0].embeds[0].data.fields.find(({ name }) => name === '제목').value, '세탁기 문의');
  assert.equal(sent[0].components[0].components[0].data.custom_id, 'ticket:close');
  assert.equal(replies[0], '문의 채널을 만들었습니다: <#ticket-a>');
});

test('담당 역할을 설정하면 티켓 권한을 주고 문의 메시지에서 멘션한다', async () => {
  const created = [];
  const sent = [];
  const channel = { id: 'ticket-a', toString: () => '<#ticket-a>', send: async (payload) => sent.push(payload) };
  const interaction = {
    customId: 'ticket:create:study', guildId: 'guild-a',
    user: { id: 'user-a', username: 'student' },
    member: { displayName: '서버 학생' },
    client: { user: { id: 'bot-a' } },
    guild: {
      roles: { everyone: { id: 'everyone-a' } },
      channels: {
        cache: new Collection(),
        create: async (payload) => { created.push(payload); return channel; },
      },
    },
    fields: { getTextInputValue: (key) => key === 'subject' ? '학습 문의' : '확인해주세요.' },
    deferReply: async () => {},
    editReply: async () => {},
  };
  const store = { get: async () => ({ categories: { study: 'category-a' }, roles: { study: 'role-a' } }) };

  await createTicket(store, interaction);

  assert.deepEqual(created[0].permissionOverwrites.map(({ id }) => id), ['everyone-a', 'user-a', 'role-a', 'bot-a']);
  assert.equal(sent[0].content, '<@user-a> <@&role-a>');
  assert.deepEqual(sent[0].allowedMentions, { users: ['user-a'], roles: ['role-a'] });
});

test('문의 종료 버튼은 관리자에게 사유 입력창을 연다', async () => {
  const modals = [];
  await showCloseModal({
    channel: { topic: 'neru-ticket:user-a:facility' },
    memberPermissions: { has: () => true },
    showModal: async (modal) => modals.push(modal.toJSON()),
  });

  assert.equal(modals[0].custom_id, 'ticket:close:submit');
  assert.equal(modals[0].components[0].components[0].custom_id, 'reason');
});

test('관리자가 티켓을 닫으면 완료 카테고리로 옮기고 신청자 권한을 제거한다', async () => {
  const directMessages = [];
  const replies = [];
  const moved = [];
  const permissions = [];
  const topics = [];
  const events = [];
  const owner = { send: async (payload) => { events.push('dm'); directMessages.push(payload); } };
  const interaction = {
    guildId: 'guild-a',
    guild: { name: '기숙사', members: { fetch: async () => owner } },
    channel: {
      topic: 'neru-ticket:user-a:facility',
      setParent: async (...args) => { events.push('move'); moved.push(args); },
      setTopic: async (topic) => { events.push('topic'); topics.push(topic); },
      permissionOverwrites: { edit: async (...args) => { events.push(args[1].ViewChannel === false ? 'deny' : 'preserve'); permissions.push(args); } },
    },
    user: { id: 'admin-a' },
    member: { displayName: '관리자' },
    memberPermissions: { has: () => true },
    options: { getString: () => '처리가 끝났습니다.' },
    deferReply: async () => { events.push('defer'); },
    editReply: async (payload) => replies.push(payload),
  };
  const store = { get: async () => ({ completedCategoryId: 'completed-a' }) };

  await closeTicket(store, interaction);

  assert.equal(directMessages[0].embeds[0].data.title, '문의 처리가 완료됐습니다.');
  assert.equal(directMessages[0].embeds[0].data.fields.find(({ name }) => name === '사유').value, '처리가 끝났습니다.');
  assert.equal(moved[0][0], 'completed-a');
  assert.equal(moved[0][1].lockPermissions, false);
  assert.equal(topics[0], 'neru-completed:user-a:facility');
  assert.equal(permissions[1][0], 'user-a');
  assert.equal(permissions[1][1].ViewChannel, false);
  assert.deepEqual(events, ['defer', 'preserve', 'move', 'dm', 'deny', 'topic']);
  assert.equal(replies[0].content, '문의를 완료 처리했습니다.');
});

test('신청자의 DM이 막혀 있어도 티켓은 완료 처리한다', async () => {
  const replies = [];
  let moved = false;
  let denied = false;
  let topic = null;
  const interaction = {
    guildId: 'guild-a',
    guild: { name: '기숙사', members: { fetch: async () => ({ send: async () => { throw new Error('DM blocked'); } }) } },
    channel: {
      topic: 'neru-ticket:user-a:other',
      setParent: async () => { moved = true; },
      setTopic: async (value) => { topic = value; },
      permissionOverwrites: { edit: async (_id, permission) => { if (permission.ViewChannel === false) denied = true; } },
    },
    user: { id: 'admin-a' },
    member: { displayName: '관리자' },
    memberPermissions: { has: () => true },
    options: { getString: () => '완료' },
    deferReply: async () => {},
    editReply: async (payload) => replies.push(payload),
  };
  const store = { get: async () => ({ completedCategoryId: 'completed-a' }) };

  await closeTicket(store, interaction);

  assert.ok(moved);
  assert.equal(topic, 'neru-completed:user-a:other');
  assert.equal(denied, false);
  assert.match(replies[0].content, /DM은 보내지 못했습니다/);
});

test('신청자 권한 차단이 실패하면 열린 토픽을 유지해 다시 처리할 수 있다', async () => {
  let topicChanged = false;
  const interaction = {
    guildId: 'guild-a',
    guild: { members: { fetch: async () => ({ send: async () => {} }) } },
    channel: {
      topic: 'neru-ticket:user-a:facility',
      setParent: async () => {},
      setTopic: async () => { topicChanged = true; },
      permissionOverwrites: {
        edit: async (_id, permission) => {
          if (permission.ViewChannel === false) throw new Error('permission update failed');
        },
      },
    },
    user: { id: 'admin-a', username: 'admin' },
    member: { displayName: '관리자' },
    memberPermissions: { has: () => true },
    options: { getString: () => '완료' },
    deferReply: async () => {},
  };
  const store = { get: async () => ({ completedCategoryId: 'completed-a' }) };

  await assert.rejects(closeTicket(store, interaction), /permission update failed/);

  assert.equal(topicChanged, false);
  assert.equal(interaction.channel.topic, 'neru-ticket:user-a:facility');
});
