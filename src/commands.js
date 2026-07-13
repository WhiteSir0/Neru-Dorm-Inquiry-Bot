import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { renderGuideCanvas } from './canvas.js';

export const categories = {
  facility: { label: '시설', option: '시설카테고리', style: ButtonStyle.Primary },
  study: { label: '학습', option: '학습카테고리', style: ButtonStyle.Success },
  life: { label: '생활', option: '생활카테고리', style: ButtonStyle.Secondary },
  other: { label: '기타', option: '기타카테고리', style: ButtonStyle.Secondary },
};

export function guideComponents() {
  return [new ActionRowBuilder().addComponents(Object.entries(categories).map(([key, category]) => new ButtonBuilder()
    .setCustomId(`ticket:new:${key}`).setLabel(category.label).setStyle(category.style)))];
}

export function commandData() {
  const setting = new SlashCommandBuilder().setName('문의설정').setDescription('문의 채널과 카테고리를 설정합니다.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((option) => option.setName('안내채널').setDescription('문의 안내를 보낼 채널').setRequired(true).addChannelTypes(ChannelType.GuildText));
  for (const category of Object.values(categories)) {
    setting.addChannelOption((option) => option.setName(category.option).setDescription(`${category.label} 문의 카테고리`).setRequired(true).addChannelTypes(ChannelType.GuildCategory));
  }
  return [setting, new SlashCommandBuilder().setName('도움말').setDescription('문의 이용 방법을 확인합니다.')];
}

export async function configureInquiry(store, interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: '관리자 권한이 필요합니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  const previous = await store.get(interaction.guildId);
  const guideChannel = interaction.options.getChannel('안내채널');
  const settings = {
    guideChannelId: guideChannel.id,
    guideMessageId: previous?.guideMessageId ?? null,
    categories: Object.fromEntries(Object.entries(categories).map(([key, category]) => [key, interaction.options.getChannel(category.option).id])),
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

export async function showHelp(interaction) {
  await interaction.reply({ content: '문의 안내의 시설·학습·생활·기타 버튼에서 문의를 남길 수 있습니다.', flags: MessageFlags.Ephemeral });
}
