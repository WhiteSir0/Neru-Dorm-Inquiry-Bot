import { Events } from 'discord.js';

export function createGuildCreateHandler({ guildIds, syncGuild }) {
  const configuredGuilds = new Set(guildIds);
  return async (guild) => {
    if (!configuredGuilds.has(guild.id)) return;
    await syncGuild(guild.id);
  };
}

export function registerGuildCreateSync(client, options) {
  client.on(Events.GuildCreate, createGuildCreateHandler(options));
}
