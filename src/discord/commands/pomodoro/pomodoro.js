import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { pomodoroManager } from '../../../domain/pomodoro/pomodoroManager.js';

function buildUrls(session) {
    const base = (process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT ?? 8080}`).replace(/\/$/, '');
    return {
        publicUrl: `${base}/pomodoro?id=${encodeURIComponent(session.id)}`,
        hostUrl: `${base}/pomodoro?id=${encodeURIComponent(session.id)}&auth=${encodeURIComponent(session.hostSecret)}`,
    };
}

export const data = new SlashCommandBuilder()
    .setName('pomodoro')
    .setDescription('Estudo em grupo com timer pomodoro.')
    .setDescriptionLocalizations({
        'pt-BR': 'Estudo em grupo com timer pomodoro.',
        'en-US': 'Group study with a pomodoro timer.',
    })
    .addSubcommand((sub) =>
        sub
            .setName('comecar')
            .setNameLocalizations({
                'en-US': 'begin',
            })
            .setDescription('Começa um pomodoro.')
            .setDescriptionLocalizations({
                'pt-BR': 'Começa um pomodoro.',
                'en-US': 'Starts a pomodoro.',
            })
            .addIntegerOption((opt) =>
                opt
                    .setName('foco')
                    .setNameLocalizations({ 'en-US': 'focus' })
                    .setDescription('Minutos de foco (padrão: 25)')
                    .setDescriptionLocalizations({
                        'pt-BR': 'Minutos de foco (padrão: 25)',
                        'en-US': 'Focus minutes (default: 25)',
                    })
                    .setMinValue(1)
                    .setMaxValue(180))
            .addIntegerOption((opt) =>
                opt
                    .setName('intervalo')
                    .setNameLocalizations({ 'en-US': 'break' })
                    .setDescription('Minutos de intervalo (padrão: 5)')
                    .setDescriptionLocalizations({
                        'pt-BR': 'Minutos de intervalo (padrão: 5)',
                        'en-US': 'Break minutes (default: 5)',
                    })
                    .setMinValue(1)
                    .setMaxValue(60)),
    )
    .addSubcommand((sub) =>
        sub
            .setName('parar')
            .setNameLocalizations({
                'en-US': 'stop',
            })
            .setDescription('Encerra a sessão de pomodoro ativa no servidor.')
            .setDescriptionLocalizations({
                'pt-BR': 'Encerra a sessão de pomodoro ativa no servidor.',
                'en-US': 'Stops the active pomodoro session in this server.',
            }),
    );

async function handleBegin(interaction) {
    const focusMin = interaction.options.getInteger('foco') ?? 25;
    const breakMin = interaction.options.getInteger('intervalo') ?? 5;

    let session;
    try {
        session = pomodoroManager.createSession({
            guildId: interaction.guildId,
            channelId: interaction.channelId,
            hostId: interaction.user.id,
            hostTag: interaction.user.tag || interaction.user.username,
            focusMin,
            breakMin,
        });
    } catch (err) {
        return interaction.reply({ content: err.message || 'Não foi possível criar a sessão.', flags: MessageFlags.Ephemeral });
    }

    const { publicUrl, hostUrl } = buildUrls(session);

    await interaction.reply({
        content: [
            `🍅 Pomodoro iniciado!`,
            `Host: <@${interaction.user.id}>`,
            `Foco: **${focusMin} min** • Intervalo: **${breakMin} min**`,
            '',
            `Painel (visualização para todos):`,
            publicUrl,
        ].join('\n'),
    });

    await interaction.followUp({
        content: [
            `🔑 **Link de controle (host)** — não compartilhe:`,
            hostUrl,
            '',
            `Esse link permite pausar, retomar, pular, iniciar próxima fase, alterar tempos e encerrar.`,
            `Se perder este link, use \`/pomodoro parar\` para encerrar a sessão.`,
        ].join('\n'),
        flags: MessageFlags.Ephemeral,
    });
}

async function handleStop(interaction) {
    const session = pomodoroManager.getSessionByGuild(interaction.guildId);
    if (!session) {
        return interaction.reply({ content: 'Não há sessão de pomodoro ativa neste servidor.', flags: MessageFlags.Ephemeral });
    }

    if (session.hostId !== interaction.user.id) {
        return interaction.reply({ content: 'Apenas o host da sessão pode encerrá-la.', flags: MessageFlags.Ephemeral });
    }

    pomodoroManager.stop(session.id);
    return interaction.reply({ content: '⏹️ Sessão de pomodoro encerrada.' });
}

export async function execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'comecar') {
        return handleBegin(interaction);
    }

    if (sub === 'parar') {
        return handleStop(interaction);
    }

    return interaction.reply({ content: 'Subcomando inválido.', flags: MessageFlags.Ephemeral });
}
