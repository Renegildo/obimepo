import { SlashCommandBuilder, MessageFlags } from 'discord.js';

export const data = new SlashCommandBuilder()
    .setName('ajuda')
    .setDescription('Obtenha informações sobre o bot.');

export async function execute(interaction) {
    await interaction.reply({
        content: `
## Como usar o bot?

### /question
Busca uma questão específica da OBMEP.
Use os campos do comando para informar **ano**, **nível**, **fase** e **questão**.

### /random
Retorna uma questão aleatória da OBMEP.
Você pode preencher só os filtros que quiser (por exemplo, só o ano ou só o nível) e o resto será sorteado.

Obs.: por enquanto, o bot só possui questões da **segunda fase** da OBMEP.
        `.trim(),
        flags: MessageFlags.Ephemeral,
    });
}
