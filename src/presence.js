import { ActivityType } from 'discord.js';

const tracks = [
  'ゴチャゴチャうるせー！ - オワタP',
  'Triple Baka - ラマーズP',
  'ザーコ - 柊マグネタイト',
  '緑は敵だ - オワタP',
];

export function startPresence(client) {
  let index = 0;
  const update = () => {
    client.user.setPresence({ activities: [{ name: tracks[index % tracks.length], type: ActivityType.Listening }], status: 'online' });
    index += 1;
  };
  update();
  return setInterval(update, 3 * 60_000);
}
