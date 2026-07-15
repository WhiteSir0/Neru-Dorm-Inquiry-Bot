import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { renderGuideCanvas } from './canvas.js';

export const categories = {
  facility: { label: '시설관리부', channelPrefix: '시설', emoji: '🛠️', option: '시설카테고리', roleOption: '시설역할', style: ButtonStyle.Primary },
  life: { label: '생활지도부', channelPrefix: '생활', emoji: '⏰', option: '생활카테고리', roleOption: '생활역할', style: ButtonStyle.Primary },
  study: { label: '학습관리부', channelPrefix: '학습', emoji: '💻', option: '학습카테고리', roleOption: '학습역할', style: ButtonStyle.Primary },
  other: { label: '기타', channelPrefix: '기타', emoji: '🎸', option: '기타카테고리', style: ButtonStyle.Primary },
};

export function guideComponents() {
  return [new ActionRowBuilder().addComponents(Object.entries(categories).map(([key, category]) => new ButtonBuilder()
    .setCustomId(`ticket:new:${key}`).setLabel(category.label).setEmoji(category.emoji).setStyle(category.style)))];
}

export function commandData() {
  const setting = new SlashCommandBuilder().setName('문의설정').setDescription('문의 채널과 카테고리를 설정합니다.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((option) => option.setName('안내채널').setDescription('문의 안내를 보낼 채널').setRequired(true).addChannelTypes(ChannelType.GuildText));
  for (const category of Object.values(categories)) {
    setting.addChannelOption((option) => option.setName(category.option).setDescription(`${category.label} 문의 카테고리`).setRequired(true).addChannelTypes(ChannelType.GuildCategory));
  }
  setting.addChannelOption((option) => option.setName('완료카테고리').setDescription('처리한 문의를 보관할 카테고리').setRequired(true).addChannelTypes(ChannelType.GuildCategory));
  for (const category of Object.values(categories).filter(({ roleOption }) => roleOption)) {
    setting.addRoleOption((option) => option.setName(category.roleOption).setDescription(`${category.label} 담당 역할`).setRequired(false));
  }
  const close = new SlashCommandBuilder().setName('티켓-닫기').setDescription('현재 문의를 완료 처리합니다.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((option) => option.setName('사유').setDescription('처리 결과 또는 사유').setRequired(true).setMaxLength(500));
  return [setting, close, new SlashCommandBuilder().setName('도움말').setDescription('문의 이용 방법을 확인합니다.')];
}

export async function configureInquiry(store, interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: '관리자 권한이 필요합니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  const guideChannel = interaction.options.getChannel('안내채널');
  if (interaction.channelId !== guideChannel.id) {
    await interaction.reply({ content: `이 명령어는 ${guideChannel}에서 실행해주세요.`, flags: MessageFlags.Ephemeral });
    return;
  }
  const previous = await store.get(interaction.guildId);
  const settings = {
    guideChannelId: guideChannel.id,
    guideMessageId: previous?.guideMessageId ?? null,
    categories: Object.fromEntries(Object.entries(categories).map(([key, category]) => [key, interaction.options.getChannel(category.option).id])),
    roles: Object.fromEntries(Object.entries(categories)
      .filter(([, category]) => category.roleOption)
      .map(([key, category]) => [key, interaction.options.getRole(category.roleOption)?.id ?? null])),
    completedCategoryId: interaction.options.getChannel('완료카테고리').id,
  };
  const payload = { files: [{ attachment: renderGuideCanvas(), name: 'neru-inquiry.png' }], components: guideComponents() };
  let message = null;
  if (settings.guideMessageId && previous?.guideChannelId === guideChannel.id) {
    message = await guideChannel.messages.fetch(settings.guideMessageId).catch(() => null);
    if (message) await message.edit({ ...payload, attachments: [] });
  }
  if (!message) message = await guideChannel.send(payload);
  settings.guideMessageId = message.id;
  await store.set(interaction.guildId, settings);
  await interaction.reply({ content: '문의 채널을 설정했습니다.', flags: MessageFlags.Ephemeral });
}

export async function refreshInquiryGuide(store, client, guildId) {
  const settings = await store.get(guildId);
  if (!settings?.guideChannelId || !settings?.guideMessageId) return;
  const guild = await client.guilds.fetch(guildId);
  const channel = await guild.channels.fetch(settings.guideChannelId);
  const message = await channel.messages.fetch(settings.guideMessageId);
  await message.edit({ components: guideComponents() });
}

export async function showHelp(store, interaction) {
  const settings = await store.get(interaction.guildId);
  const content = settings?.guideChannelId
    ? `<#${settings.guideChannelId}>에 있는 문의 버튼을 눌러주세요.`
    : '문의 채널이 아직 설정되지 않았습니다.';
  await interaction.reply({ content, flags: MessageFlags.Ephemeral });
}
