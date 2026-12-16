import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { Client, Collection, GatewayIntentBits } from 'discord.js';
import { createHttpServer } from './httpServer.js';

dotenv.config();

const token = process.env.BOT_TOKEN;

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ],
});

client.on('debug', console.log);
client.on('warn', console.log);
client.on('error', console.log);

client.commands = new Collection();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const foldersPath = join(__dirname, '../discord/commands');
const commandFolders = readdirSync(foldersPath);

for (const folder of commandFolders) {
    const commandsPath = join(foldersPath, folder);
    const commandFiles = readdirSync(commandsPath).filter((file) => file.endsWith('.js'));
    for (const file of commandFiles) {
        const filePath = join(commandsPath, file);

        const commandModule = await import(`file://${filePath}`);
        const command = commandModule.default || commandModule;

        if ('data' in command && 'execute' in command) {
            client.commands.set(command.data.name, command);
        } else {
            console.log(`[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`);
        }
    }
}

const eventsPath = join(__dirname, '../discord/events');
const eventFiles = readdirSync(eventsPath).filter((file) => file.endsWith('.js'));
for (const file of eventFiles) {
    const filePath = join(eventsPath, file);

    const eventModule = await import(`file://${filePath}`);
    const event = eventModule.default || eventModule;

    if (event.once) {
        client.once(event.name, async (...args) => await event.execute(...args));
    } else {
        client.on(event.name, async (...args) => await event.execute(...args));
    }
}

if (process.env.NODE_ENV === 'production') {
    console.log('Running on production mode.');
} else {
    console.log('Running on development mode.');
}

await client.login(token);

const port = Number(process.env.PORT ?? 8080);
const server = createHttpServer();
server.listen(port, () => {
    console.log(`HTTP server running on port ${port}.`);
});
