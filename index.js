const { Client, GatewayIntentBits, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const fs = require('fs');
const token = fs.readFileSync('token.txt', 'utf8').trim();

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
});

// ─────────────────────────────────────────
//  CONFIG
// ─────────────────────────────────────────
const TESTER_ROLE      = 'Tier Tester';
const PING_ROLE        = 'Tier Testing Ping';
const COOLDOWN_MS      = 10_000;

// ─────────────────────────────────────────
//  PERSISTENT DATA
// ─────────────────────────────────────────
function loadJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file)); } catch { return fallback; }
}
function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

let history     = loadJSON('history.json', {});
let pending     = loadJSON('pending.json', {});
let openTesters = loadJSON('testers.json', {});

// ─────────────────────────────────────────
//  MAPS
// ─────────────────────────────────────────
const roleMap = {
  'PvP':           t => `${t} PvP`,
  'Enchanted PvP': t => `${t} Enchanted PvP`,
  'UHC':           t => `${t} UHC`,
  'Skywars':       t => `${t} Skywars`,
  'Potion':        t => `${t} Pot`,
  'Bedwars':       t => `${t} Bedwars`,
};

const allTiers = ['HT1','LT1','HT2','LT2','HT3','LT3','HT4','LT4','HT5','LT5'];

const tierColors = {
  HT1: 0xFFD700, LT1: 0xFFC200,
  HT2: 0x00BFFF, LT2: 0x009FCC,
  HT3: 0x3DBA6F, LT3: 0x2E9E5A,
  HT4: 0xE07B39, LT4: 0xC06030,
  HT5: 0x999999, LT5: 0x777777,
};

const tierRank = {
  HT1:1, LT1:2, HT2:3, LT2:4, HT3:5,
  LT3:6, HT4:7, LT4:8, HT5:9, LT5:10,
};

// ─────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────
const cooldowns = new Map();

function hasCooldown(userId) {
  if (!cooldowns.has(userId)) return false;
  if (Date.now() - cooldowns.get(userId) < COOLDOWN_MS) return true;
  cooldowns.delete(userId);
  return false;
}

function setCooldown(userId) {
  cooldowns.set(userId, Date.now());
}

function isTesterOrAdmin(member) {
  return (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.roles.cache.some(r => r.name === TESTER_ROLE)
  );
}

function deny(i) {
  return i.reply({
    embeds: [
      new EmbedBuilder()
        .setColor(0xED4245)
        .setDescription(`**Access Denied**\nYou need the **${TESTER_ROLE}** role to use this command.`)
    ],
    ephemeral: true
  });
}

async function stripAndAssignRole(guild, member, mode, newTier) {
  for (const t of allTiers) {
    const rn = roleMap[mode](t);
    const r  = guild.roles.cache.find(x => x.name === rn);
    if (r && member.roles.cache.has(r.id)) {
      await member.roles.remove(r).catch(() => {});
    }
  }
  const nr = guild.roles.cache.find(x => x.name === roleMap[mode](newTier));
  if (nr) await member.roles.add(nr).catch(() => {});
}

function pushHistory(userId, mode, tier) {
  if (!history[userId])        history[userId] = {};
  if (!history[userId][mode])  history[userId][mode] = [];
  history[userId][mode].push(tier);
  saveJSON('history.json', history);
}

// ─────────────────────────────────────────
//  READY
// ─────────────────────────────────────────
client.once('ready', () => {
  console.log(`Online as ${client.user.tag}`);
  client.user.setActivity('Tier Testing', { type: 3 }); // Watching
});

// ─────────────────────────────────────────
//  INTERACTIONS
// ─────────────────────────────────────────
client.on('interactionCreate', async i => {
  if (!i.isChatInputCommand()) return;

  const guild  = i.guild;
  const member = await guild.members.fetch(i.user.id).catch(() => null);
  if (!member) return;

  const pingChannel    = guild.channels.cache.find(c => c.name === '🛎️┃tier-testing-ping');
  const resultsChannel = guild.channels.cache.find(c => c.name === '🥇┃results');
  const ticketChannel  = guild.channels.cache.find(c => c.name === '🎟️┃tier-testing-ticket');
  const pingRole       = guild.roles.cache.find(r => r.name === PING_ROLE);

  // ══════════════════════════════════════
  //  /tping
  // ══════════════════════════════════════
  if (i.commandName === 'tping') {
    if (!isTesterOrAdmin(member)) return deny(i);

    if (hasCooldown(i.user.id)) {
      const remaining = Math.ceil((COOLDOWN_MS - (Date.now() - cooldowns.get(i.user.id))) / 1000);
      return i.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFEE75C)
            .setDescription(`Wait **${remaining}s** before opening another session.`)
        ],
        ephemeral: true
      });
    }

    const mode = i.options.getString('gamemode');

    // Log pending + open tester
    pending[i.user.id]     = { username: i.user.username, mode, timestamp: Date.now() };
    openTesters[i.user.id] = { username: i.user.username, mode, timestamp: Date.now() };
    saveJSON('pending.json', pending);
    saveJSON('testers.json', openTesters);

    if (pingChannel) {
      const ticketMention = ticketChannel ? `<#${ticketChannel.id}>` : '#tier-testing-ticket';
      const roleMention   = pingRole ? `<@&${pingRole.id}>` : '@Tier Testing Ping';

      await pingChannel.send({
        content: roleMention,
        embeds: [
          new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('Tier Testing — Open')
            .setDescription(
              `${i.user} is now open for testing.\n` +
              `Head to ${ticketMention} to open a ticket and get tested.`
            )
            .addFields(
              { name: 'Tester', value: `${i.user}`, inline: true },
              { name: 'Gamemode', value: mode, inline: true }
            )
            .setTimestamp()
            .setFooter({ text: i.user.username, iconURL: i.user.displayAvatarURL({ dynamic: true }) })
        ]
      });
    }

    setCooldown(i.user.id);
    return i.reply({
      embeds: [new EmbedBuilder().setColor(0x57F287).setDescription('Session opened and ping sent.')],
      ephemeral: true
    });
  }

  // ══════════════════════════════════════
  //  /result
  // ══════════════════════════════════════
  if (i.commandName === 'result') {
    if (!isTesterOrAdmin(member)) return deny(i);

    const user     = i.options.getUser('user');
    const tier     = i.options.getString('tier');
    const mode     = i.options.getString('gamemode');
    const avg      = i.options.getNumber('avg_hp');
    const comments = i.options.getString('comments');

    const target = await guild.members.fetch(user.id).catch(() => null);
    if (target) await stripAndAssignRole(guild, target, mode, tier);

    pushHistory(user.id, mode, tier);

    delete pending[user.id];
    delete openTesters[i.user.id];
    saveJSON('pending.json', pending);
    saveJSON('testers.json', openTesters);

    // Build embed
    let desc = '';
    desc += `**Player**\n${user}\n\n`;
    desc += `**Tester**\n${i.user}\n\n`;
    desc += `**Mode**\n${mode}\n\n`;
    desc += `**Tier Earned**\n${tier}\n\n`;

    if (mode === 'PvP' && avg !== null) desc += `**Avg HP**\n${avg}\n\n`;
    if (comments) desc += `**Comments**\n${comments}\n\n`;

    const modeHistory = history[user.id]?.[mode] ?? [];
    if (modeHistory.length > 1) {
      desc += `**History**\n${modeHistory.slice(-5).join(' → ')}`;
    }

    const embed = new EmbedBuilder()
      .setColor(tierColors[tier] ?? 0x5865F2)
      .setTitle('Tier Test Results')
      .setDescription(desc.trim())
      .setTimestamp()
      .setFooter({ text: user.username, iconURL: user.displayAvatarURL({ dynamic: true }) });

    if (resultsChannel) resultsChannel.send({ embeds: [embed] });

    // DM player
    user.send({
      embeds: [
        new EmbedBuilder()
          .setColor(tierColors[tier] ?? 0x5865F2)
          .setTitle('Your Tier Result')
          .setDescription(
            `**${user.username}**, your result has been posted.\n\n` +
            `**Mode:** ${mode}\n` +
            `**Tier:** ${tier}` +
            (mode === 'PvP' && avg !== null ? `\n**Avg HP:** ${avg}` : '') +
            (comments ? `\n**Comments:** ${comments}` : '')
          )
          .setTimestamp()
      ]
    }).catch(() => {});

    return i.reply({
      embeds: [new EmbedBuilder().setColor(0x57F287).setDescription('Result posted.')],
      ephemeral: true
    });
  }

  // ══════════════════════════════════════
  //  /addtier
  // ══════════════════════════════════════
  if (i.commandName === 'addtier') {
    if (!isTesterOrAdmin(member)) return deny(i);

    const user   = i.options.getUser('user');
    const tier   = i.options.getString('tier');
    const mode   = i.options.getString('gamemode');
    const reason = i.options.getString('reason') ?? 'No reason provided';

    const target = await guild.members.fetch(user.id).catch(() => null);
    if (target) await stripAndAssignRole(guild, target, mode, tier);

    pushHistory(user.id, mode, tier);

    const embed = new EmbedBuilder()
      .setColor(tierColors[tier] ?? 0x5865F2)
      .setTitle('Tier Added')
      .setDescription(
        `**Player**\n${user}\n\n` +
        `**Added by**\n${i.user}\n\n` +
        `**Mode**\n${mode}\n\n` +
        `**Tier**\n${tier}\n\n` +
        `**Reason**\n${reason}`
      )
      .setTimestamp()
      .setFooter({ text: user.username, iconURL: user.displayAvatarURL({ dynamic: true }) });

    if (resultsChannel) resultsChannel.send({ embeds: [embed] });

    user.send({
      embeds: [
        new EmbedBuilder()
          .setColor(tierColors[tier] ?? 0x5865F2)
          .setTitle('Tier Assigned')
          .setDescription(
            `**${user.username}**, a tier has been manually assigned to you.\n\n` +
            `**Mode:** ${mode}\n**Tier:** ${tier}\n**Reason:** ${reason}`
          )
          .setTimestamp()
      ]
    }).catch(() => {});

    return i.reply({
      embeds: [new EmbedBuilder().setColor(0x57F287).setDescription(`**${tier} ${mode}** assigned to ${user}.`)],
      ephemeral: true
    });
  }

  // ══════════════════════════════════════
  //  /profile
  // ══════════════════════════════════════
  if (i.commandName === 'profile') {
    const user     = i.options.getUser('user');
    const userData = history[user.id];

    if (!userData || Object.keys(userData).length === 0) {
      return i.reply({
        embeds: [new EmbedBuilder().setColor(0xED4245).setDescription(`**${user.username}** has no tier history yet.`)],
        ephemeral: true
      });
    }

    let desc = '';
    for (const [mode, tiers] of Object.entries(userData)) {
      const latest  = tiers[tiers.length - 1];
      const line    = tiers.length > 1 ? tiers.slice(-5).join(' → ') : latest;
      desc += `**${mode}**\nCurrent: **${latest}** | History: ${line}\n\n`;
    }

    return i.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x5865F2)
          .setTitle(`${user.username} — Tier Profile`)
          .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
          .setDescription(desc.trim())
          .setTimestamp()
          .setFooter({ text: user.username, iconURL: user.displayAvatarURL({ dynamic: true }) })
      ]
    });
  }

  // ══════════════════════════════════════
  //  /leaderboard
  // ══════════════════════════════════════
  if (i.commandName === 'leaderboard') {
    const mode    = i.options.getString('gamemode');
    const entries = [];

    for (const [userId, modes] of Object.entries(history)) {
      if (modes[mode]?.length > 0) {
        const latest = modes[mode][modes[mode].length - 1];
        entries.push({ userId, tier: latest, rank: tierRank[latest] ?? 99 });
      }
    }

    if (entries.length === 0) {
      return i.reply({
        embeds: [new EmbedBuilder().setColor(0xED4245).setDescription(`No results found for **${mode}** yet.`)],
        ephemeral: true
      });
    }

    entries.sort((a, b) => a.rank - b.rank);

    let desc = '';
    entries.slice(0, 10).forEach((e, idx) => {
      desc += `**${idx + 1}.** <@${e.userId}> — **${e.tier}**\n`;
    });

    return i.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xFFD700)
          .setTitle(`${mode} — Leaderboard`)
          .setDescription(desc.trim())
          .setTimestamp()
      ]
    });
  }

  // ══════════════════════════════════════
  //  /pending
  // ══════════════════════════════════════
  if (i.commandName === 'pending') {
    if (!isTesterOrAdmin(member)) return deny(i);

    const entries = Object.entries(pending);

    if (entries.length === 0) {
      return i.reply({
        embeds: [new EmbedBuilder().setColor(0x57F287).setDescription('No players are currently pending.')],
        ephemeral: true
      });
    }

    let desc = '';
    for (const [userId, data] of entries) {
      const ago = Math.floor((Date.now() - data.timestamp) / 60000);
      desc += `<@${userId}> — **${data.mode}** — ${ago}m ago\n`;
    }

    return i.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xFEE75C)
          .setTitle('Pending Players')
          .setDescription(desc.trim())
          .setTimestamp()
      ],
      ephemeral: true
    });
  }

  // ══════════════════════════════════════
  //  /tierers
  // ══════════════════════════════════════
  if (i.commandName === 'tierers') {
    const entries = Object.entries(openTesters);

    if (entries.length === 0) {
      return i.reply({
        embeds: [new EmbedBuilder().setColor(0xED4245).setDescription('No testers are currently open.')]
      });
    }

    let desc = '';
    for (const [userId, data] of entries) {
      const ago = Math.floor((Date.now() - data.timestamp) / 60000);
      desc += `<@${userId}> — **${data.mode}** — open for ${ago}m\n`;
    }

    return i.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x57F287)
          .setTitle('Open Testers')
          .setDescription(desc.trim())
          .setTimestamp()
      ]
    });
  }
});

// ─────────────────────────────────────────
//  CRASH GUARD — keeps bot alive on errors
// ─────────────────────────────────────────
process.on('unhandledRejection', err => {
  console.error('Unhandled rejection:', err);
});

client.login(token);
