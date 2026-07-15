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

export async function showCloseModal(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: '관리자 권한이 필요합니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  if (!interaction.channel?.topic?.startsWith('neru-ticket:')) {
    await interaction.reply({ content: '문의 채널에서만 사용할 수 있습니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  const modal = new ModalBuilder().setCustomId('ticket:close:submit').setTitle('문의 종료');
  const reason = new TextInputBuilder().setCustomId('reason').setLabel('처리 사유')
    .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000);
  modal.addComponents(new ActionRowBuilder().addComponents(reason));
  await interaction.showModal(modal);
}

function channelName(prefix, displayName, userId) {
  const name = displayName.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `${prefix}-${name || userId.slice(-6)}`.slice(0, 90);
}

export async function createTicket(store, interaction) {
  const key = interaction.customId.split(':')[2];
  const category = categories[key];
  const settings = await store.get(interaction.guildId);
  const parentId = settings?.categories?.[key];
  const roleId = settings?.roles?.[key] ?? null;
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
    name: channelName(category.channelPrefix, interaction.member?.displayName ?? interaction.user.globalName ?? interaction.user.username ?? interaction.user.id, interaction.user.id),
    type: ChannelType.GuildText,
    parent: parentId,
    topic: marker,
    permissionOverwrites: [
      { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
      ...(roleId ? [{ id: roleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] }] : []),
      { id: interaction.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MentionEveryone] },
    ],
  });
  const embed = new EmbedBuilder().setColor(0xf6d640).setTitle(`${category.label} 문의`)
    .addFields(
      { name: '문의자', value: `<@${interaction.user.id}>`, inline: true },
      { name: '제목', value: interaction.fields.getTextInputValue('subject') },
      { name: '내용', value: interaction.fields.getTextInputValue('body') },
    );
  const closeButton = new ButtonBuilder().setCustomId('ticket:close').setLabel('문의 종료').setStyle(ButtonStyle.Danger);
  const mentions = [`<@${interaction.user.id}>`, ...(roleId ? [`<@&${roleId}>`] : [])];
  await channel.send({
    content: mentions.join(' '),
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(closeButton)],
    allowedMentions: { users: [interaction.user.id], roles: roleId ? [roleId] : [] },
  });
  await interaction.editReply(`문의 채널을 만들었습니다: ${channel}`);
  return channel;
}

export async function closeTicket(store, interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: '관리자 권한이 필요합니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  const match = interaction.channel?.topic?.match(/^neru-ticket:(\d+|[^:]+):([^:]+)$/);
  if (!match) {
    await interaction.reply({ content: '문의 채널에서만 사용할 수 있습니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  const settings = await store.get(interaction.guildId);
  if (!settings?.completedCategoryId) {
    await interaction.reply({ content: '완료 카테고리가 설정되지 않았습니다.', flags: MessageFlags.Ephemeral });
    return;
  }
  const [, ownerId, key] = match;
  const reason = interaction.isModalSubmit?.()
    ? interaction.fields.getTextInputValue('reason')
    : interaction.options.getString('사유', true);
  const category = categories[key];
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const embed = new EmbedBuilder().setColor(0x57c785).setTitle('문의 처리가 완료됐습니다.')
    .addFields(
      { name: '문의', value: category?.label ?? '기타', inline: true },
      { name: '사유', value: reason },
      { name: '처리', value: interaction.member?.displayName ?? interaction.user.username, inline: true },
    );
  await interaction.channel.permissionOverwrites.edit(ownerId, {
    ViewChannel: true,
    SendMessages: false,
    ReadMessageHistory: true,
  }, { reason: `문의 완료 처리 중: ${interaction.user.id}` });
  await interaction.channel.setParent(settings.completedCategoryId, { lockPermissions: false, reason: `문의 완료: ${interaction.user.id}` });

  let dmSent = true;
  try {
    const owner = await interaction.guild.members.fetch(ownerId);
    await owner.send({ embeds: [embed] });
  } catch {
    dmSent = false;
  }
  if (dmSent) {
    await interaction.channel.permissionOverwrites.edit(ownerId, { ViewChannel: false }, { reason: `문의 완료: ${interaction.user.id}` });
  }
  await interaction.channel.setTopic(`neru-completed:${ownerId}:${key}`);
  await interaction.editReply({
    content: dmSent ? '문의를 완료 처리했습니다.' : '문의를 완료 처리했습니다. 신청자에게 DM은 보내지 못했습니다.',
  });
}
