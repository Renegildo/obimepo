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

### /medalhas aluno
Busca um aluno pelo nome no **Hubmep** e no **medalhas.online**.
Se houver mais de um aluno com o mesmo nome, use o menu para escolher o correto (nome + UF + escola).

### /pomodoro comecar
Inicia uma sessão de pomodoro compartilhado.
Após o uso do comando o bot gera um link onde aparecerá o timer para todos e um link para o host.

### /pomodoro parar
Para a sessão de pomodoro ativa que você criou anteriormente
(especialmente útil caso tenha perdido o link de host original).

Obs.: por enquanto, o bot só possui questões da **segunda fase** da OBMEP.
        `.trim(),
        flags: MessageFlags.Ephemeral,
    });
}
