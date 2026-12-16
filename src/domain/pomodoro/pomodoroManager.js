import { randomUUID } from 'node:crypto';

const DEFAULT_FOCUS_MIN = 25;
const DEFAULT_BREAK_MIN = 5;

function newSecret() {
    return randomUUID().replace(/-/g, '');
}

export class PomodoroManager {
    constructor() {
        /** @type {Map<string, any>} */
        this.sessions = new Map();
    }

    createSession({ guildId, channelId, hostId, hostTag, focusMin = DEFAULT_FOCUS_MIN, breakMin = DEFAULT_BREAK_MIN }) {
        const existing = this.getSessionByGuild(guildId);
        if (existing) {
            throw new Error('Já existe uma sessão de pomodoro ativa neste servidor. Use /pomodoro parar para encerrar a sessão atual.');
        }

        this._validateDurations(focusMin, breakMin);

        const id = randomUUID().slice(0, 8);
        const session = {
            id,
            hostSecret: newSecret(),
            guildId,
            channelId,
            hostId,
            hostTag,
            focusMs: focusMin * 60 * 1000,
            breakMs: breakMin * 60 * 1000,
            phase: 'focus', // focus | break | paused-focus | paused-break | focus-ended | break-ended | finished
            running: true,
            cycle: 1,
            remainingMs: focusMin * 60 * 1000,
            endsAt: Date.now() + focusMin * 60 * 1000,
            createdAt: Date.now(),
            timeout: null,
        };

        this.sessions.set(id, session);
        this._schedule(session);
        return session;
    }

    getSession(id) {
        return this.sessions.get(id) || null;
    }

    getSessionByGuild(guildId) {
        for (const session of this.sessions.values()) {
            if (session.guildId === guildId && session.phase !== 'finished') return session;
        }
        return null;
    }

    isHost(sessionId, secret) {
        const session = this.getSession(sessionId);
        return !!session && !!secret && session.hostSecret === secret;
    }

    getPublicState(session) {
        const remainingMs = this._remainingMs(session);
        return {
            id: session.id,
            guildId: session.guildId,
            hostId: session.hostId,
            hostTag: session.hostTag,
            phase: session.phase,
            running: session.running,
            cycle: session.cycle,
            remainingMs,
            remainingSeconds: Math.max(0, Math.ceil(remainingMs / 1000)),
            focusMs: session.focusMs,
            breakMs: session.breakMs,
            endsAt: session.running ? session.endsAt : null,
            serverNow: Date.now(),
        };
    }

    _validateDurations(focusMin, breakMin) {
        if (!Number.isInteger(focusMin) || focusMin < 1 || focusMin > 180) {
            throw new Error('O tempo de foco deve ser entre 1 e 180 minutos.');
        }
        if (!Number.isInteger(breakMin) || breakMin < 1 || breakMin > 60) {
            throw new Error('O tempo de intervalo deve ser entre 1 e 60 minutos.');
        }
    }

    _remainingMs(session) {
        if (!session.running) return Math.max(0, session.remainingMs);
        return Math.max(0, session.endsAt - Date.now());
    }

    _clearTimeout(session) {
        if (session.timeout) {
            clearTimeout(session.timeout);
            session.timeout = null;
        }
    }

    _schedule(session) {
        this._clearTimeout(session);
        if (!session.running) return;
        const ms = Math.max(0, session.endsAt - Date.now());
        session.timeout = setTimeout(() => {
            this._handlePhaseEnd(session);
        }, ms);
    }

    _handlePhaseEnd(session) {
        if (!this.sessions.has(session.id) || !session.running) return;
        session.running = false;
        session.remainingMs = 0;
        session.endsAt = null;
        const endedPhase = session.phase; // 'focus' | 'break'
        session.phase = endedPhase === 'focus' ? 'focus-ended' : 'break-ended';
    }

    pause(sessionId) {
        const session = this.getSession(sessionId);
        if (!session) throw new Error('Sessão não encontrada.');
        if (!session.running) throw new Error('A sessão já está pausada.');
        if (session.phase.endsWith('-ended') || session.phase === 'finished') throw new Error('A sessão não está em andamento.');

        session.remainingMs = this._remainingMs(session);
        session.running = false;
        session.endsAt = null;
        session.phase = session.phase === 'focus' ? 'paused-focus' : 'paused-break';
        this._clearTimeout(session);
        return session;
    }

    resume(sessionId) {
        const session = this.getSession(sessionId);
        if (!session) throw new Error('Sessão não encontrada.');
        if (session.running) throw new Error('A sessão já está rodando.');
        if (session.phase !== 'paused-focus' && session.phase !== 'paused-break') {
            throw new Error('Não há nada para retomar.');
        }

        session.phase = session.phase === 'paused-focus' ? 'focus' : 'break';
        session.running = true;
        session.endsAt = Date.now() + session.remainingMs;
        this._schedule(session);
        return session;
    }

    skip(sessionId) {
        const session = this.getSession(sessionId);
        if (!session) throw new Error('Sessão não encontrada.');
        if (session.phase === 'finished') throw new Error('A sessão já foi encerrada.');

        const currentPhase = this._currentPhaseKind(session);
        if (!currentPhase) throw new Error('Não há fase para pular.');

        this._clearTimeout(session);
        session.running = false;
        session.remainingMs = 0;
        session.endsAt = null;
        session.phase = currentPhase === 'focus' ? 'focus-ended' : 'break-ended';
        return session;
    }

    startNext(sessionId) {
        const session = this.getSession(sessionId);
        if (!session) throw new Error('Sessão não encontrada.');
        if (session.phase !== 'focus-ended' && session.phase !== 'break-ended') {
            throw new Error('A fase atual ainda não terminou.');
        }

        const nextPhase = session.phase === 'focus-ended' ? 'break' : 'focus';
        if (nextPhase === 'focus') session.cycle += 1;

        session.phase = nextPhase;
        session.running = true;
        session.remainingMs = nextPhase === 'focus' ? session.focusMs : session.breakMs;
        session.endsAt = Date.now() + session.remainingMs;
        this._schedule(session);
        return session;
    }

    updateSettings(sessionId, { focusMin, breakMin }) {
        const session = this.getSession(sessionId);
        if (!session) throw new Error('Sessão não encontrada.');
        if (session.phase === 'finished') throw new Error('A sessão já foi encerrada.');

        this._validateDurations(focusMin, breakMin);

        const oldFocusMs = session.focusMs;
        const oldBreakMs = session.breakMs;
        session.focusMs = focusMin * 60 * 1000;
        session.breakMs = breakMin * 60 * 1000;

        const kind = this._currentPhaseKind(session);
        if (kind) {
            const oldTotal = kind === 'focus' ? oldFocusMs : oldBreakMs;
            const newTotal = kind === 'focus' ? session.focusMs : session.breakMs;
            const remaining = this._remainingMs(session);
            const elapsed = Math.max(0, oldTotal - remaining);
            const newRemaining = Math.min(newTotal, Math.max(0, newTotal - elapsed));

            if (session.running) {
                session.remainingMs = newRemaining;
                session.endsAt = Date.now() + newRemaining;
                this._schedule(session);
                // If adjustment makes it end immediately, handle cleanly.
                if (newRemaining === 0) {
                    this._handlePhaseEnd(session);
                }
            } else if (session.phase.endsWith('-ended')) {
                // Keep ended state; next phase uses updated durations.
                session.remainingMs = 0;
            } else {
                // Paused: preserve elapsed time, clamp to new duration.
                session.remainingMs = newRemaining;
            }
        }

        return session;
    }

    stop(sessionId) {
        const session = this.getSession(sessionId);
        if (!session) throw new Error('Sessão não encontrada.');
        this._clearTimeout(session);
        session.running = false;
        session.remainingMs = 0;
        session.endsAt = null;
        session.phase = 'finished';
        this.sessions.delete(sessionId);
        return session;
    }

    _currentPhaseKind(session) {
        if (session.phase === 'focus' || session.phase === 'paused-focus' || session.phase === 'focus-ended') return 'focus';
        if (session.phase === 'break' || session.phase === 'paused-break' || session.phase === 'break-ended') return 'break';
        return null;
    }
}

export const pomodoroManager = new PomodoroManager();
