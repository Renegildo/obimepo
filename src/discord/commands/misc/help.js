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

Exemplo equivalente ao formato interno: \`2021n3f2q3\` (ano 2021, nível 3, fase 2, questão 3).

### /random
Retorna uma questão aleatória da OBMEP.
Você pode preencher só os filtros que quiser (por exemplo, só o ano ou só o nível) e o resto será sorteado.

### Formato da questão
O identificador segue o padrão \`<ano>n<nivel>f<fase>q<questao>\`, sempre começando com o **ano**. O restante pode vir em qualquer ordem.

Exemplos válidos:
- \`2021n3f2q3\`
- \`2019f2n2q1\`
- \`2005q3f2n2\`

Exemplos inválidos:
- \`n3f2q32021\` (ano não está no início)
- \`2019f2n3\` (falta o número da questão)
- \`2021n3q3\` (falta a fase)
- \`2023f2q5\` (falta o nível)

Obs.: por enquanto, o bot só possui questões da **segunda fase** da OBMEP.
        `.trim(),
        flags: MessageFlags.Ephemeral,
    });
}
