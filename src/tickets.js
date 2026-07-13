import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { categories } from './commands.js';

export async function showInquiryModal(interaction) {
  const key = interaction.customId.split(':')[2];
  const category = categories[key];
  if (!category) return;
  const modal = new ModalBuilder().setCustomId(`ticket:create:${key}`).setTitle(`${category.label} 문의`);
  const subject = new TextInputBuilder().setCustomId('subject').setLabel('제목').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100);
  const body = new TextInputBuilder().setCustomId('body').setLabel('문의 내용').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500);
  modal.addComponents(new ActionRowBuilder().addComponents(subject), new ActionRowBuilder().addComponents(body));
  await interaction.showModal(modal);
}

function channelName(label, user) {
  const name = (user.globalName ?? user.username ?? user.id).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `${label}-${name || user.id.slice(-6)}`.slice(0, 90);
}

export async function createTicket(store, interaction) {
  const key = interaction.customId.split(':')[2];
  const category = categories[key];
  const settings = await store.get(interaction.guildId);
  const parentId = settings?.categories?.[key];
  if (!category || !parentId) {
    await interaction.reply({ content: '문의 채널 설정을 찾지 못했습니다.', flags: MessageFlags.Ephemeral });
    return null;
  }
  const marker = `neru-ticket:${interaction.user.id}:${key}`;
  const existing = interaction.guild.channels.cache.find((channel) => channel.topic === marker);
  if (existing) {
    await interaction.reply({ content: `이미 열린 문의가 있습니다: ${existing}`, flags: MessageFlags.Ephemeral });
    return existing;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const channel = await interaction.guild.channels.create({
    name: channelName(category.label, interaction.user),
    type: ChannelType.GuildText,
    parent: parentId,
    topic: marker,
    permissionOverwrites: [
      { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
      { id: interaction.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] },
    ],
  });
  const embed = new EmbedBuilder().setColor(0xf6d640).setTitle(`${category.label} 문의`)
    .addFields(
      { name: '문의자', value: `<@${interaction.user.id}>`, inline: true },
      { name: '제목', value: interaction.fields.getTextInputValue('subject') },
      { name: '내용', value: interaction.fields.getTextInputValue('body') },
    );
  const close = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`ticket:close:${interaction.user.id}`).setLabel('문의 종료').setStyle(ButtonStyle.Danger));
  await channel.send({ content: `<@${interaction.user.id}>`, embeds: [embed], components: [close], allowedMentions: { users: [interaction.user.id] } });
  await interaction.editReply(`문의 채널을 만들었습니다: ${channel}`);
  return channel;
}

function canClose(interaction, ownerId) {
  return interaction.user.id === ownerId
    || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
    || interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
}

export async function requestClose(interaction) {
  const ownerId = interaction.customId.split(':')[2];
  if (!canClose(interaction, ownerId)) {
    await interaction.reply({ content: '문의자 또는 관리자만 종료할 수 있습니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`ticket:confirm-close:${ownerId}`).setLabel('종료하기').setStyle(ButtonStyle.Danger));
  await interaction.reply({ content: '이 문의 채널을 종료할까요?', components: [row], flags: MessageFlags.Ephemeral });
}

export async function confirmClose(interaction) {
  const ownerId = interaction.customId.split(':')[3];
  if (!canClose(interaction, ownerId)) {
    await interaction.reply({ content: '문의자 또는 관리자만 종료할 수 있습니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.channel.delete(`문의 종료: ${interaction.user.id}`);
}
