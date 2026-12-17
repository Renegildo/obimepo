import http from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pomodoroManager } from '../domain/pomodoro/pomodoroManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const POMODORO_PAGE_PATH = join(__dirname, 'pomodoroPage.html');
const ASSETS_DIR = join(__dirname, 'pomodoro-assets');

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.png': 'image/png',
    '.js': 'text/javascript; charset=utf-8',
};

function json(res, status, body) {
    const data = JSON.stringify(body);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
    });
    res.end(data);
}

function readBody(req) {
    return new Promise((resolve) => {
        let data = '';
        req.on('data', (chunk) => { data += chunk; if (data.length > 10000) req.destroy(); });
        req.on('end', () => {
            try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); }
        });
        req.on('error', () => resolve({}));
    });
}

function getPomodoroPage() {
    return readFileSync(POMODORO_PAGE_PATH, 'utf8');
}

function notFound(res) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
}

function serveAsset(res, pathname) {
    // Only serve files from the pomodoro-assets directory.
    const rel = pathname.replace(/^\/pomodoro-assets\/?/, '');
    if (!rel || rel.includes('..') || rel.includes('\\')) return notFound(res);
    const filePath = join(ASSETS_DIR, rel);
    if (!filePath.startsWith(ASSETS_DIR)) return notFound(res);
    try {
        const data = readFileSync(filePath);
        const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' });
        res.end(data);
    } catch {
        return notFound(res);
    }
}

export function createHttpServer() {
    return http.createServer(async (req, res) => {
        try {
            const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
            const { pathname } = url;

            if (req.method === 'GET' && pathname === '/health') {
                res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('OK\n');
                return;
            }

            if (req.method === 'GET' && pathname === '/pomodoro') {
                const html = getPomodoroPage();
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
                res.end(html);
                return;
            }

            if (req.method === 'GET' && pathname.startsWith('/pomodoro-assets/')) {
                return serveAsset(res, pathname);
            }

            const stateMatch = pathname.match(/^\/api\/pomodoro\/([^/]+)\/state$/);
            if (req.method === 'GET' && stateMatch) {
                const id = decodeURIComponent(stateMatch[1]);
                const session = pomodoroManager.getSession(id);
                if (!session) return json(res, 404, { error: 'Sessão não encontrada.' });
                return json(res, 200, pomodoroManager.getPublicState(session));
            }

            const actionMatch = pathname.match(/^\/api\/pomodoro\/([^/]+)\/action$/);
            if (req.method === 'POST' && actionMatch) {
                const id = decodeURIComponent(actionMatch[1]);
                const body = await readBody(req);
                const action = body?.action;
                const auth = body?.auth;
                const session = pomodoroManager.getSession(id);
                if (!session) return json(res, 404, { error: 'Sessão não encontrada.' });

                if (!pomodoroManager.isHost(id, auth)) {
                    return json(res, 403, { error: 'Apenas o host pode controlar a sessão.' });
                }

                try {
                    if (action === 'pause') pomodoroManager.pause(id);
                    else if (action === 'resume') pomodoroManager.resume(id);
                    else if (action === 'skip') pomodoroManager.skip(id);
                    else if (action === 'next') pomodoroManager.startNext(id);
                    else if (action === 'settings') {
                        const focusMin = Number(body?.focusMin);
                        const breakMin = Number(body?.breakMin);
                        pomodoroManager.updateSettings(id, { focusMin, breakMin });
                    }
                    else if (action === 'stop') {
                        pomodoroManager.stop(id);
                        return json(res, 200, { ok: true, state: { id, phase: 'finished', running: false, remainingMs: 0 } });
                    } else {
                        return json(res, 400, { error: 'Ação inválida.' });
                    }

                    const updated = pomodoroManager.getSession(id);
                    return json(res, 200, { ok: true, state: pomodoroManager.getPublicState(updated) });
                } catch (err) {
                    return json(res, 400, { error: err.message || 'Não foi possível executar a ação.' });
                }
            }

            if (req.method === 'GET' && pathname === '/') {
                res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Obimepo bot running.\n');
                return;
            }

            return notFound(res);
        } catch (err) {
            console.error('[http] error', err);
            return json(res, 500, { error: 'Erro interno.' });
        }
    });
}
