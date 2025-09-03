import 'dotenv/config';
import express from 'express';
import { Client, GatewayIntentBits, Partials, PermissionsBitField, ChannelType } from 'discord.js';
import { joinVoiceChannel, entersState, VoiceConnectionStatus } from '@discordjs/voice';

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates
    ],
    partials: [Partials.Channel]
});

const PREFIX = process.env.PREFIX || '.';
const VC_CHANNEL_ID = process.env.VC_CHANNEL_ID;

// -------------------- HTTP Server (Render Keep-Alive) --------------------
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => res.send('Bot aktif!'));
app.listen(PORT, () => console.log(`HTTP server port ${PORT} üzerinde çalışıyor`));

// -------------------- Bot Hazırlığı --------------------
client.once('ready', async () => { // ready event uyarısız
    console.log(`${client.user.tag} olarak giriş yapıldı!`);

    client.user.setActivity('.isim | .ban | .kick', { type: 'LISTENING' });
    client.user.setPresence({ status: 'online' });

    // Ses kanalına bağlan
    try {
        const channel = await client.channels.fetch(VC_CHANNEL_ID);
        if (!channel || channel.type !== ChannelType.GuildVoice) {
            console.log('Ses kanalı bulunamadı veya geçersiz.');
            return;
        }

        const connection = joinVoiceChannel({
            channelId: channel.id,
            guildId: channel.guild.id,
            adapterCreator: channel.guild.voiceAdapterCreator,
            selfDeaf: false
        });

        await entersState(connection, VoiceConnectionStatus.Ready, 60_000);
        console.log('Bot ses kanalına başarıyla bağlandı!');
    } catch (err) {
        console.error('Ses kanalına bağlanırken hata:', err.message || err);
    }
});

// -------------------- Komutlar --------------------
client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.guild) return;

    // Reklam engelleme
    const ads = ["discord.gg", ".com", "gg", "/", ".gg", "sunucumuza", "sunucu", ".net"];
    if (ads.some(ad => message.content.includes(ad))) {
        await message.delete().catch(() => {});
        const reply = await message.reply('Reklam yapamazsın!').catch(() => {});
        if (reply) setTimeout(() => reply.delete().catch(() => {}), 5000);
        return;
    }

    if (!message.content.startsWith(PREFIX)) return;
    const args = message.content.slice(PREFIX.length).trim().split(/ +/);
    const command = args.shift().toLowerCase();

    // .isim komutu
    if (command === 'isim') {
        if (!message.member.permissions.has(PermissionsBitField.Flags.ManageNicknames)) 
            return message.reply('Bunu yapmak için yetkin yok.');

        const id = args[0];
        const isim = args[1];
        const yas = args[2];
        if (!id || !isim || !yas) return message.reply('Doğru kullanım: .isim ID İsim Yaş');

        const member = await message.guild.members.fetch(id).catch(() => null);
        if (!member) return message.reply('Kullanıcı bulunamadı.');

        try {
            await member.setNickname(`${isim} | ${yas}`);
            message.reply(`${member.user.tag} başarıyla isim değiştirildi.`);
        } catch {
            message.reply('Bir hata oluştu.');
        }
    }

    // .ban komutu
    else if (command === 'ban') {
        if (!message.member.permissions.has(PermissionsBitField.Flags.BanMembers)) return;

        const id = args[0];
        const reason = args.slice(1).join(' ') || 'Sebep belirtilmedi';
        if (!id) return message.reply('Bir kullanıcı ID belirt.');

        const member = await message.guild.members.fetch(id).catch(() => null);
        if (!member) return message.reply('Kullanıcı bulunamadı.');

        if (member.roles.highest.position >= message.guild.members.me.roles.highest.position)
            return message.reply('Bu kullanıcıyı banlayamam, rolü benim rolümden yüksek veya eşit.');

        try {
            await member.ban({ reason }).catch(() => {});
            await member.send(`Sunucudan banlandın. Sebep: ${reason}`).catch(() => {});
            message.reply(`${member.user.tag} banlandı.`);
        } catch {
            message.reply('Bir hata oluştu.');
        }
    }

    // .kick komutu
    else if (command === 'kick') {
        if (!message.member.permissions.has(PermissionsBitField.Flags.KickMembers)) return;

        const id = args[0];
        const reason = args.slice(1).join(' ') || 'Sebep belirtilmedi';
        if (!id) return message.reply('Bir kullanıcı ID belirt.');

        const member = await message.guild.members.fetch(id).catch(() => null);
        if (!member) return message.reply('Kullanıcı bulunamadı.');

        if (member.roles.highest.position >= message.guild.members.me.roles.highest.position)
            return message.reply('Bu kullanıcıyı kickleyemem, rolü benim rolümden yüksek veya eşit.');

        try {
            await member.kick(reason).catch(() => {});
            await member.send(`Sunucudan atıldın. Sebep: ${reason}`).catch(() => {});
            message.reply(`${member.user.tag} sunucudan atıldı.`);
        } catch {
            message.reply('Bir hata oluştu.');
        }
    }
});

// -------------------- Koruma --------------------
client.on('roleDelete', async (role) => {
    try {
        await role.guild.roles.create({
            name: role.name,
            color: role.color,
            permissions: role.permissions,
            reason: 'Rol silme koruması'
        });
    } catch (err) {
        console.error(err);
    }
});

client.on('channelDelete', async (channel) => {
    try {
        await channel.guild.channels.create({
            name: channel.name,
            type: channel.type === 0 ? ChannelType.GuildText : ChannelType.GuildVoice,
            reason: 'Kanal silme koruması'
        });
    } catch (err) {
        console.error(err);
    }
});

client.login(process.env.TOKEN);
