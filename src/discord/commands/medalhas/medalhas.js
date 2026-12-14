import {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ComponentType,
    MessageFlags,
} from 'discord.js';
import { MedalhasApi } from '../../../domain/medalhas/medalhasApi.js';
import { HubmepApi } from '../../../domain/hubmep/hubmepApi.js';
import { mergeAwards, countMedals, inferYears } from '../../../domain/medalhas/awardUtils.js';
import { getHubmepDetailForName } from '../../../domain/medalhas/hubmepMatch.js';

const MEDAL_EMOJI = {
    'Ouro': '🥇',
    'Prata': '🥈',
    'Bronze': '🥉',
    'Menção Honrosa': '🎖️',
};

const MEDAL_RANK = {
    'Ouro': 1,
    'Prata': 2,
    'Bronze': 3,
    'Menção Honrosa': 4,
};

const ORDER_OPTIONS = {
    ano: { label: 'Ano (mais recente)', sort: sortByYear },
    olimpiada: { label: 'Olimpíada', sort: sortByOlympiad },
    premiacao: { label: 'Premiação (ouro → menção)', sort: sortByMedal },
    nivel: { label: 'Nível', sort: sortByLevel },
};

function medalEmoji(medalha) {
    return MEDAL_EMOJI[medalha] || '🏅';
}

function formatMedals(medalhas = {}) {
    const ouro = medalhas.ouro ?? 0;
    const prata = medalhas.prata ?? 0;
    const bronze = medalhas.bronze ?? 0;
    const mencao = medalhas.mencao_honrosa ?? 0;
    const total = medalhas.total ?? (ouro + prata + bronze + mencao);
    return `${MEDAL_EMOJI['Ouro']} ${ouro}  ${MEDAL_EMOJI['Prata']} ${prata}  ${MEDAL_EMOJI['Bronze']} ${bronze}  ${MEDAL_EMOJI['Menção Honrosa']} ${mencao}\nTotal: **${total}**`;
}

function uniqueSchoolNames(aluno) {
    const schools = Array.isArray(aluno?.escolas) ? aluno.escolas : [];
    return [...new Set(schools.map((s) => s?.nome).filter(Boolean))];
}

function formatSchools(aluno) {
    const unique = uniqueSchoolNames(aluno);
    if (unique.length === 0) return 'Não informada';
    const shown = unique.slice(-2);
    const extra = unique.length - shown.length;
    return shown.join(' • ') + (extra > 0 ? ` (+${extra})` : '');
}

function primarySchool(aluno) {
    const unique = uniqueSchoolNames(aluno);
    return unique[unique.length - 1] || 'Escola não informada';
}

function formatYears(anos) {
    if (!anos || (!anos.de && !anos.ate)) return 'Não informado';
    if (anos.de && anos.ate && anos.de !== anos.ate) return `${anos.de}–${anos.ate}`;
    return String(anos.de ?? anos.ate);
}

function medalhasProfileUrl(aluno) {
    if (aluno?.perfil) return aluno.perfil;
    if (!aluno?.id) return 'https://medalhas.online';
    const slug = encodeURIComponent(
        String(aluno.id)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\|/g, '-')
            .replace(/\s+/g, '-')
    );
    return `https://medalhas.online/aluno/${slug}`;
}

function formatAwardLine(p) {
    const year = p?.ano ?? '?';
    const olympiad = p?.olimpiada || p?.olimpiadaNome || 'Olimpíada';
    const medal = p?.medalha || 'Premiação';
    const emoji = medalEmoji(medal);
    let level = '';
    if (p?.nivel) {
        const nivel = String(p.nivel).trim();
        level = /^\d+$/.test(nivel) ? ` • Nível ${nivel}` : ` • ${nivel}`;
    }
    return `${emoji} **${year}** • ${olympiad} — ${medal}${level}`;
}

function chunkLines(lines, maxLen) {
    const chunks = [];
    let current = '';
    for (const line of lines) {
        const next = current ? `${current}\n${line}` : line;
        if (next.length > maxLen && current) {
            chunks.push(current);
            current = line;
        } else {
            current = next;
        }
    }
    if (current) chunks.push(current);
    return chunks;
}

function embedLength(embed) {
    const d = embed.data || {};
    let total = 0;
    total += d.title?.length ?? 0;
    total += d.description?.length ?? 0;
    total += d.footer?.text?.length ?? 0;
    total += d.author?.name?.length ?? 0;
    for (const f of d.fields ?? []) {
        total += (f.name?.length ?? 0) + (f.value?.length ?? 0);
    }
    return total;
}

function truncate(text, max) {
    if (!text) return '';
    return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function normalizeForSort(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function levelSortValue(level) {
    const raw = String(level || '').trim();
    if (!raw) return 999;
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
    const key = normalizeForSort(raw);
    if (key === 'junior' || key === 'jr' || key === 'j') return 10;
    if (key === 'senior' || key === 'sr' || key === 's') return 20;
    return 50;
}

function compareBase(a, b) {
    // stable-ish tiebreaker: year desc, olympiad, medal, level
    const ay = a?.ano ?? -1;
    const by = b?.ano ?? -1;
    if (by !== ay) return by - ay;
    const ao = normalizeForSort(a?.olimpiada).localeCompare(normalizeForSort(b?.olimpiada));
    if (ao !== 0) return ao;
    const am = (MEDAL_RANK[a?.medalha] ?? 99) - (MEDAL_RANK[b?.medalha] ?? 99);
    if (am !== 0) return am;
    return levelSortValue(a?.nivel) - levelSortValue(b?.nivel);
}

function sortByYear(a, b) {
    const ay = a?.ano ?? -1;
    const by = b?.ano ?? -1;
    if (by !== ay) return by - ay;
    return compareBase(a, b);
}

function sortByOlympiad(a, b) {
    const ao = normalizeForSort(a?.olimpiada).localeCompare(normalizeForSort(b?.olimpiada));
    if (ao !== 0) return ao;
    return compareBase(a, b);
}

function sortByMedal(a, b) {
    const am = (MEDAL_RANK[a?.medalha] ?? 99) - (MEDAL_RANK[b?.medalha] ?? 99);
    if (am !== 0) return am;
    return compareBase(a, b);
}

function sortByLevel(a, b) {
    const al = levelSortValue(a?.nivel) - levelSortValue(b?.nivel);
    if (al !== 0) return al;
    return compareBase(a, b);
}

function sortAwards(awards, order) {
    const sorter = ORDER_OPTIONS[order]?.sort || sortByYear;
    return [...awards].sort(sorter);
}

function buildAlunoEmbed({ nome, uf, escolas, anos, pontosImpa, olimpiadas, premiacoes, fontes, warnings, totalResultados, order }) {
    const titleName = nome || 'Aluno';
    const ufLabel = uf ? ` (${uf})` : '';
    const counts = countMedals(premiacoes);

    const sourceLinks = [];
    if (fontes?.hubmep) sourceLinks.push(`[Hubmep](${fontes.hubmep})`);
    if (fontes?.medalhas) sourceLinks.push(`[medalhas.online](${fontes.medalhas})`);

    const orderLabel = ORDER_OPTIONS[order]?.label || ORDER_OPTIONS.ano.label;
    const embed = new EmbedBuilder()
        .setTitle(`${titleName}${ufLabel}`)
        .setURL(fontes?.hubmep || fontes?.medalhas || 'https://medalhas.online')
        .setDescription(`Dados combinados das duas fontes, sem premiações repetidas.${sourceLinks.length ? ` Fontes: ${sourceLinks.join(' • ')}` : ''}`)
        .addFields(
            { name: 'Resumo', value: formatMedals(counts), inline: false },
            { name: 'Anos', value: formatYears(anos), inline: true },
            { name: 'Pontuação (IMPA)', value: String(pontosImpa ?? '—'), inline: true },
            { name: 'Escola(s)', value: formatSchools({ escolas }), inline: false },
        )
        .setFooter({ text: `Hubmep (prioridade) + medalhas.online • ${totalResultados ?? 1} resultado(s) • Ordem: ${orderLabel}` })
        .setTimestamp();

    if (Array.isArray(olimpiadas) && olimpiadas.length > 0) {
        const list = olimpiadas.slice(0, 15).join(', ');
        const extra = olimpiadas.length > 15 ? ` (+${olimpiadas.length - 15})` : '';
        embed.addFields({ name: 'Olimpíadas', value: list + extra, inline: false });
    }

    if (premiacoes.length > 0) {
        const lines = premiacoes.map(formatAwardLine);
        const chunks = chunkLines(lines, 950);

        let usedFields = embed.data.fields?.length ?? 0;
        let usedChars = embedLength(embed);
        let shownLines = 0;
        let chunkIndex = 0;

        for (const chunk of chunks) {
            if (usedFields >= 25) break;
            const name = chunkIndex === 0 ? `Premiações (${premiacoes.length})` : '\u200B';
            const nextChars = usedChars + name.length + chunk.length;
            if (nextChars > 5900) break;
            embed.addFields({ name, value: chunk, inline: false });
            usedFields += 1;
            usedChars = nextChars;
            shownLines += chunk.split('\n').filter(Boolean).length;
            chunkIndex += 1;
        }

        const hiddenCount = lines.length - shownLines;
        if (hiddenCount > 0 && (embed.data.fields?.length ?? 0) < 25) {
            const links = [fontes?.hubmep, fontes?.medalhas].filter(Boolean).join(' • ');
            embed.addFields({
                name: 'Lista completa',
                value: `+${hiddenCount} premiação(ões) não exibida(s) por limite do Discord.${links ? ` Perfis: ${links}` : ''}`,
                inline: false,
            });
        }
    } else {
        embed.addFields({ name: 'Premiações', value: 'Nenhuma premiação encontrada.', inline: false });
    }

    if (warnings?.length) {
        embed.addFields({ name: 'Avisos', value: warnings.join('\n').slice(0, 1000), inline: false });
    }

    return embed;
}

function formatOptionLabel(aluno) {
    const nome = aluno.nome || 'Aluno';
    const uf = aluno.uf || '??';
    const total = aluno.medalhas?.total ?? 0;
    return truncate(`${nome} (${uf}) — ${total} premiação(ões)`, 100);
}

function formatOptionDescription(aluno) {
    const school = primarySchool(aluno);
    const uf = aluno.uf || '??';
    const years = formatYears(aluno.anos);
    return truncate(`${school} • ${uf} • ${years}`, 100);
}

function buildAlunoSelectRow(alunos, selectedIndex = 0) {
    const options = alunos.slice(0, 25).map((aluno, index) => ({
        label: formatOptionLabel(aluno),
        description: formatOptionDescription(aluno),
        value: String(index),
        default: index === selectedIndex,
    }));

    const menu = new StringSelectMenuBuilder()
        .setCustomId('medalhas:aluno:select')
        .setPlaceholder('Selecione o aluno correto')
        .addOptions(options);

    return new ActionRowBuilder().addComponents(menu);
}

function buildOrderSelectRow(order = 'ano') {
    const menu = new StringSelectMenuBuilder()
        .setCustomId('medalhas:aluno:order')
        .setPlaceholder('Ordenar premiações por…')
        .addOptions(Object.entries(ORDER_OPTIONS).map(([value, cfg]) => ({
            label: cfg.label,
            value,
            default: value === order,
        })));

    return new ActionRowBuilder().addComponents(menu);
}

async function fetchMedalhasById(aluno) {
    const detail = await MedalhasApi.getAluno(aluno.id);
    if (detail?.aluno) return { ...aluno, ...detail.aluno };
    return aluno;
}

async function buildMergedPerson(nome, medalhasAluno, hubmepSearchCache) {
    const warnings = [];
    let hubmepPerson = null;

    try {
        const hub = await getHubmepDetailForName(nome, hubmepSearchCache, medalhasAluno);
        hubmepPerson = hub.person;
        if (hub.warning) warnings.push(hub.warning);
        if (!hub.configured) {
            warnings.push('Hubmep não configurado (HUBMEP_API_KEY ausente). Adicione a chave no .env e reinicie o bot.');
        }
    } catch (error) {
        warnings.push(`Hubmep: ${error.message || 'falha ao consultar.'}`);
    }

    const hubmepAwards = (hubmepPerson?.premiacoes || []).map((p) => ({
        ...p,
        fonte: hubmepPerson?.url || 'https://hubmep.denoyr.com',
        fonteNome: 'Hubmep',
    }));
    const medalhasAwards = (medalhasAluno?.premiacoes || []).map((p) => ({
        ...p,
        fonte: medalhasProfileUrl(medalhasAluno),
        fonteNome: 'medalhas.online',
    }));

    const premiacoes = mergeAwards(hubmepAwards, medalhasAwards);
    const olimpiadas = [...new Set(premiacoes.map((a) => a.olimpiada).filter(Boolean))];

    return {
        nome: hubmepPerson?.nome || medalhasAluno?.nome || nome,
        uf: medalhasAluno?.uf || null,
        escolas: medalhasAluno?.escolas || [],
        anos: inferYears(premiacoes) || medalhasAluno?.anos || null,
        pontosImpa: medalhasAluno?.pontos?.impa ?? medalhasAluno?.pontos ?? null,
        olimpiadas,
        premiacoes,
        fontes: {
            hubmep: hubmepPerson?.url || null,
            medalhas: medalhasAluno ? medalhasProfileUrl(medalhasAluno) : null,
        },
        warnings,
    };
}

export const data = new SlashCommandBuilder()
    .setName('medalhas')
    .setDescription('Consulta medalhas no Hubmep + medalhas.online (experimental).')
    .addSubcommand((subcommand) =>
        subcommand
            .setName('aluno')
            .setDescription('Busca um aluno pelo nome (Hubmep + medalhas.online).')
            .addStringOption((option) =>
                option
                    .setName('nome')
                    .setDescription('Nome do aluno (ex.: "erick akira koga")')
                    .setRequired(true)
            )
    );

export async function execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    if (subcommand !== 'aluno') {
        return await interaction.reply({ content: 'Subcomando não suportado.', ephemeral: true });
    }

    const nome = interaction.options.getString('nome', true).trim();
    if (nome.length < 2) {
        return await interaction.reply({ content: 'Digite um nome com pelo menos 2 caracteres.', ephemeral: true });
    }

    await interaction.deferReply();

    const hubmepSearchCache = new Map();

    let medalhasSearch;
    try {
        medalhasSearch = await MedalhasApi.searchAlunos(nome, { limite: 25, premiacoes: 0 });
    } catch (error) {
        medalhasSearch = { total: 0, alunos: [], error: error.message };
    }

    const medalhasAlunos = medalhasSearch.alunos || [];
    let selectedIndex = 0;
    let selectedOrder = 'ano';

    // Sem alunos no medalhas.online: tenta apenas o Hubmep (sem UF/escola para desambiguar).
    if (medalhasAlunos.length === 0) {
        try {
            const merged = await buildMergedPerson(nome, null, hubmepSearchCache);
            if (medalhasSearch.error) merged.warnings.push(`medalhas.online: ${medalhasSearch.error}`);

            if (!merged.fontes.hubmep && !merged.fontes.medalhas) {
                const warn = merged.warnings.length ? `\n\nAvisos:\n- ${merged.warnings.join('\n- ')}` : '';
                return await interaction.editReply({
                    content: `Nenhum aluno encontrado para "${nome}" no Hubmep/medalhas.online.${warn}`,
                });
            }

            const embed = buildAlunoEmbed({
                ...merged,
                premiacoes: sortAwards(merged.premiacoes, selectedOrder),
                totalResultados: 1,
                order: selectedOrder,
            });

            const response = await interaction.editReply({
                embeds: [embed],
                components: [buildOrderSelectRow(selectedOrder)],
            });

            const collector = response.createMessageComponentCollector({
                componentType: ComponentType.StringSelect,
                time: 120_000,
            });

            collector.on('collect', async (selectInteraction) => {
                if (selectInteraction.user.id !== interaction.user.id) {
                    await selectInteraction.reply({ content: 'Apenas quem usou o comando pode alterar a ordenação.', flags: MessageFlags.Ephemeral });
                    return;
                }
                if (selectInteraction.customId !== 'medalhas:aluno:order') return;
                const nextOrder = selectInteraction.values[0];
                if (!ORDER_OPTIONS[nextOrder]) {
                    await selectInteraction.reply({ content: 'Ordenação inválida.', flags: MessageFlags.Ephemeral });
                    return;
                }
                selectedOrder = nextOrder;
                await selectInteraction.deferUpdate();
                const updated = buildAlunoEmbed({
                    ...merged,
                    premiacoes: sortAwards(merged.premiacoes, selectedOrder),
                    totalResultados: 1,
                    order: selectedOrder,
                });
                await selectInteraction.editReply({ embeds: [updated], components: [buildOrderSelectRow(selectedOrder)] });
            });

            collector.on('end', async () => {
                try {
                    const disabled = buildOrderSelectRow(selectedOrder);
                    disabled.components[0].setDisabled(true);
                    await interaction.editReply({ components: [disabled] });
                } catch {}
            });

            return;
        } catch (error) {
            const errMsg = medalhasSearch.error ? `\nmedalhas.online: ${medalhasSearch.error}` : '';
            return await interaction.editReply({ content: `${error.message || 'Erro ao consultar fontes.'}${errMsg}` });
        }
    }

    const totalResultados = medalhasSearch.total ?? medalhasAlunos.length;

    let selectedMedalhas;
    try {
        selectedMedalhas = await fetchMedalhasById(medalhasAlunos[selectedIndex]);
    } catch (error) {
        return await interaction.editReply({ content: error.message || 'Erro ao buscar detalhes do aluno.' });
    }

    const buildReply = async (medalhasAluno, index, order) => {
        const merged = await buildMergedPerson(nome, medalhasAluno, hubmepSearchCache);
        const embed = buildAlunoEmbed({
            ...merged,
            premiacoes: sortAwards(merged.premiacoes, order),
            totalResultados,
            order,
        });
        const components = [];
        if (medalhasAlunos.length > 1) components.push(buildAlunoSelectRow(medalhasAlunos, index));
        components.push(buildOrderSelectRow(order));
        const content = medalhasAlunos.length > 1
            ? `Encontrei ${totalResultados} resultado(s) para "${nome}". Selecione o aluno correto abaixo (nome + UF + escola; mostrando até 25):`
            : null;
        return { content, embeds: [embed], components };
    };

    const response = await interaction.editReply(await buildReply(selectedMedalhas, selectedIndex, selectedOrder));

    const collector = response.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: 120_000,
    });

    collector.on('collect', async (selectInteraction) => {
        if (selectInteraction.user.id !== interaction.user.id) {
            await selectInteraction.reply({
                content: 'Apenas quem usou o comando pode usar este menu.',
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        if (selectInteraction.customId === 'medalhas:aluno:order') {
            const nextOrder = selectInteraction.values[0];
            if (!ORDER_OPTIONS[nextOrder]) {
                await selectInteraction.reply({ content: 'Ordenação inválida.', flags: MessageFlags.Ephemeral });
                return;
            }
            selectedOrder = nextOrder;
            await selectInteraction.deferUpdate();
            try {
                const medalhasAluno = await fetchMedalhasById(medalhasAlunos[selectedIndex]);
                await selectInteraction.editReply(await buildReply(medalhasAluno, selectedIndex, selectedOrder));
            } catch (error) {
                await selectInteraction.followUp({ content: error.message || 'Erro ao atualizar ordenação.', flags: MessageFlags.Ephemeral }).catch(() => {});
            }
            return;
        }

        if (selectInteraction.customId === 'medalhas:aluno:select') {
            const idx = Number(selectInteraction.values[0]);
            if (!Number.isInteger(idx) || !medalhasAlunos[idx]) {
                await selectInteraction.reply({ content: 'Seleção inválida.', flags: MessageFlags.Ephemeral });
                return;
            }

            await selectInteraction.deferUpdate();
            try {
                const medalhasAluno = await fetchMedalhasById(medalhasAlunos[idx]);
                selectedIndex = idx;
                await selectInteraction.editReply(await buildReply(medalhasAluno, selectedIndex, selectedOrder));
            } catch (error) {
                await selectInteraction.followUp({ content: error.message || 'Erro ao buscar detalhes do aluno selecionado.', flags: MessageFlags.Ephemeral }).catch(() => {});
            }
        }
    });

    collector.on('end', async () => {
        try {
            const components = [];
            if (medalhasAlunos.length > 1) {
                const alunoRow = buildAlunoSelectRow(medalhasAlunos, selectedIndex);
                alunoRow.components[0].setDisabled(true);
                components.push(alunoRow);
            }
            const orderRow = buildOrderSelectRow(selectedOrder);
            orderRow.components[0].setDisabled(true);
            components.push(orderRow);
            await interaction.editReply({ components });
        } catch {
            // Mensagem pode ter sido apagada ou interação expirada.
        }
    });
}
