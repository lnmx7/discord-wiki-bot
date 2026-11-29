require('dotenv').config();
const { Client, EmbedBuilder, Events, GatewayIntentBits, REST, Routes, SlashCommandBuilder } = require('discord.js');

const commands = [
  new SlashCommandBuilder()
    .setName('wiki')
    .setDescription('ملخص موضوع من ويكيبيديا')
    .addStringOption((o) => o.setName('query').setDescription('الموضوع').setMaxLength(100).setRequired(true))
    .addStringOption((o) => o.setName('lang').setDescription('اللغة').addChoices({ name: 'العربية', value: 'ar' }, { name: 'English', value: 'en' })),
].map((c) => c.toJSON());

async function fetchSummary(lang, query) {
  const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`, {
    signal: AbortSignal.timeout(8_000),
    headers: { 'user-agent': 'wiki-discord-bot/1.0' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  console.log(`Logged in as ${c.user.tag}`);
  const rest = new REST().setToken(process.env.DISCORD_TOKEN);
  const route = process.env.GUILD_ID
    ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID)
    : Routes.applicationCommands(process.env.CLIENT_ID);
  await rest.put(route, { body: commands });
  console.log('Slash commands registered');
});

client.on(Events.InteractionCreate, async (i) => {
  if (!i.isChatInputCommand() || i.commandName !== 'wiki') return;
  const query = i.options.getString('query', true).trim();
  const lang = i.options.getString('lang') ?? 'ar';
  await i.deferReply();
  try {
    const page = await fetchSummary(lang, query);
    if (!page) return await i.editReply('ما لقيت صفحة بهذا الاسم.');
    if (page.type === 'disambiguation') return await i.editReply('الموضوع فيه أكثر من معنى، جرب كلمة أدق.');
    const embed = new EmbedBuilder()
      .setTitle(page.title)
      .setDescription((page.extract || 'لا يوجد ملخص.').slice(0, 1500))
      .setColor(0x5865f2);
    const url = page.content_urls?.desktop?.page;
    if (url) embed.setURL(url);
    return await i.editReply({ embeds: [embed] });
  } catch (err) {
    console.error('Wiki lookup failed:', err.message);
    return i.editReply('تعذّر الوصول لويكيبيديا الآن.');
  }
});

if (!process.env.DISCORD_TOKEN) throw new Error('ضع DISCORD_TOKEN في ملف .env');
client.login(process.env.DISCORD_TOKEN);
