import 'dotenv/config';
import { Client, Events, GatewayIntentBits, MessageFlags, REST, Routes } from 'discord.js';
import { commandData, configureInquiry, refreshInquiryGuide, showHelp } from './commands.js';
import { loadConfig } from './config.js';
import { startPresence } from './presence.js';
import { GuildStore } from './store.js';
import { closeTicket, createTicket, showCloseModal, showInquiryModal } from './tickets.js';

const config = loadConfig();
const store = new GuildStore(config.databasePath);
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (readyClient) => {
  const rest = new REST().setToken(config.token);
  const body = commandData().map((command) => command.toJSON());
  for (const guildId of config.guildIds) {
    try {
      await rest.put(Routes.applicationGuildCommands(config.clientId, guildId), { body });
      await refreshInquiryGuide(store, readyClient, guildId);
    } catch (error) {
      console.warn('길드 설정 갱신 건너뜀', { guildId, code: error?.code ?? 'unknown' });
    }
  }
  startPresence(readyClient);
  console.log(`Logged in as ${readyClient.user.tag}`);
});

client.on(Events.GuildDelete, async (guild) => {
  await store.remove(guild.id);
  console.log('서버 데이터 정리 완료', { guildId: guild.id });
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (!config.guildIds.includes(interaction.guildId)) {
      if (interaction.isRepliable()) await interaction.reply({ content: '지정된 서버에서만 사용할 수 있습니다.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (interaction.isChatInputCommand() && interaction.commandName === '문의설정') await configureInquiry(store, interaction);
    else if (interaction.isChatInputCommand() && interaction.commandName === '티켓-닫기') await closeTicket(store, interaction);
    else if (interaction.isChatInputCommand() && interaction.commandName === '도움말') await showHelp(store, interaction);
    else if (interaction.isButton() && interaction.customId.startsWith('ticket:new:')) await showInquiryModal(interaction);
    else if (interaction.isButton() && interaction.customId.startsWith('ticket:close')) await showCloseModal(interaction);
    else if (interaction.isModalSubmit() && interaction.customId.startsWith('ticket:create:')) await createTicket(store, interaction);
    else if (interaction.isModalSubmit() && interaction.customId === 'ticket:close:submit') await closeTicket(store, interaction);
  } catch (error) {
    console.error('[interaction]', error);
    const payload = { content: '처리 중 오류가 발생했습니다.', flags: MessageFlags.Ephemeral };
    if (interaction.replied || interaction.deferred) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});

await client.login(config.token);
