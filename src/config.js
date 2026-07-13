export function loadConfig(env = process.env) {
  const guildIds = (env.DISCORD_GUILD_IDS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  const config = {
    token: env.DISCORD_BOT_TOKEN?.trim(),
    clientId: env.DISCORD_CLIENT_ID?.trim(),
    guildIds: [...new Set(guildIds)],
    databasePath: env.DB_PATH?.trim() || './database',
  };
  for (const [name, value] of [['DISCORD_BOT_TOKEN', config.token], ['DISCORD_CLIENT_ID', config.clientId]]) {
    if (!value) throw new Error(`${name} is required`);
  }
  if (!config.guildIds.length) throw new Error('DISCORD_GUILD_IDS is required');
  return config;
}
