import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Collection, PermissionFlagsBits } from 'discord.js';
import { renderGuideCanvas } from '../src/canvas.js';
import { commandData, guideComponents } from '../src/commands.js';
import { GuildStore } from '../src/store.js';
import { createTicket } from '../src/tickets.js';

test('문의 안내는 네 종류 버튼과 PNG Canvas를 만든다', () => {
  const labels = guideComponents()[0].components.map(({ data }) => data.label);
  const image = renderGuideCanvas();

  assert.deepEqual(labels, ['시설', '학습', '생활', '기타']);
  assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(image.length > 20_000);
});

test('문의설정은 안내 채널과 카테고리 네 개를 받는다', () => {
  const command = commandData()[0].toJSON();

  assert.equal(command.default_member_permissions, String(PermissionFlagsBits.Administrator));
  assert.deepEqual(command.options.map(({ name }) => name), ['안내채널', '시설카테고리', '학습카테고리', '생활카테고리', '기타카테고리']);
  assert.ok(command.options.every(({ required }) => required));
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

  assert.equal(created[0].parent, 'category-a');
  assert.equal(created[0].topic, 'neru-ticket:user-a:facility');
  assert.deepEqual(created[0].permissionOverwrites.map(({ id }) => id), ['everyone-a', 'user-a', 'bot-a']);
  assert.equal(sent[0].embeds[0].data.fields.find(({ name }) => name === '제목').value, '세탁기 문의');
  assert.equal(replies[0], '문의 채널을 만들었습니다: <#ticket-a>');
});
