const { REST, Routes, SlashCommandBuilder } = require('discord.js');
const fs = require('fs');
const token = fs.readFileSync('token.txt', 'utf8').trim();
const CLIENT_ID = "1489532558457831525";
const GUILDS = ["1489533717750747217", "1453147221892792515"];

const gamemodeChoices = [
  { name: 'PvP', value: 'PvP' },
  { name: 'Enchanted PvP', value: 'Enchanted PvP' },
  { name: 'UHC', value: 'UHC' },
  { name: 'Skywars', value: 'Skywars' },
  { name: 'Potion', value: 'Potion' },
  { name: 'Bedwars', value: 'Bedwars' },
];

const tierChoices = [
  { name: 'HT1', value: 'HT1' }, { name: 'LT1', value: 'LT1' },
  { name: 'HT2', value: 'HT2' }, { name: 'LT2', value: 'LT2' },
  { name: 'HT3', value: 'HT3' }, { name: 'LT3', value: 'LT3' },
  { name: 'HT4', value: 'HT4' }, { name: 'LT4', value: 'LT4' },
  { name: 'HT5', value: 'HT5' }, { name: 'LT5', value: 'LT5' },
];

const commands = [
  new SlashCommandBuilder()
    .setName('tping')
    .setDescription('Open a tier testing session and ping members')
    .addStringOption(opt =>
      opt.setName('gamemode')
        .setDescription('Select gamemode')
        .setRequired(true)
        .addChoices(...gamemodeChoices)
    ),

  new SlashCommandBuilder()
    .setName('result')
    .setDescription('Post a tier test result')
    .addUserOption(opt => opt.setName('user').setRequired(true).setDescription('Player'))
    .addStringOption(opt => opt.setName('tier').setRequired(true).setDescription('Tier earned').addChoices(...tierChoices))
    .addStringOption(opt => opt.setName('gamemode').setRequired(true).setDescription('Gamemode').addChoices(...gamemodeChoices))
    .addNumberOption(opt => opt.setName('avg_hp').setDescription('Average HP (PvP only)'))
    .addStringOption(opt => opt.setName('comments').setDescription('Comments')),

  new SlashCommandBuilder()
    .setName('addtier')
    .setDescription('Manually assign a tier to a player')
    .addUserOption(opt => opt.setName('user').setRequired(true).setDescription('Player'))
    .addStringOption(opt => opt.setName('tier').setRequired(true).setDescription('Tier').addChoices(...tierChoices))
    .addStringOption(opt => opt.setName('gamemode').setRequired(true).setDescription('Gamemode').addChoices(...gamemodeChoices))
    .addStringOption(opt => opt.setName('reason').setDescription('Reason')),

  new SlashCommandBuilder()
    .setName('profile')
    .setDescription("View a player's full tier profile")
    .addUserOption(opt => opt.setName('user').setRequired(true).setDescription('Player')),

  new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('View top tiered players for a gamemode')
    .addStringOption(opt =>
      opt.setName('gamemode')
        .setRequired(true)
        .setDescription('Gamemode')
        .addChoices(...gamemodeChoices)
    ),

  new SlashCommandBuilder()
    .setName('pending')
    .setDescription('List players waiting to be tested'),

  new SlashCommandBuilder()
    .setName('tierers')
    .setDescription('Show testers currently open'),

].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(token);

(async () => {
  for (const guild of GUILDS) {
    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, guild),
      { body: commands }
    );
    console.log(`✅ Registered commands in ${guild}`);
  }
})();
