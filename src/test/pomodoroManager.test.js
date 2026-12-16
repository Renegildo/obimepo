import { jest } from '@jest/globals';

import { PomodoroManager } from '../domain/pomodoro/pomodoroManager.js';

describe('PomodoroManager', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('creates a focus session and computes remaining time', () => {
    const mgr = new PomodoroManager();
    const session = mgr.createSession({
      guildId: 'g1',
      channelId: 't1',
      hostId: 'u1',
      hostTag: 'user#1',
      focusMin: 25,
      breakMin: 5,
    });

    expect(session.phase).toBe('focus');
    expect(session.running).toBe(true);
    expect(session.hostSecret).toEqual(expect.any(String));
    expect(mgr.getPublicState(session).remainingSeconds).toBe(25 * 60);

    jest.advanceTimersByTime(60_000);
    expect(mgr.getPublicState(session).remainingSeconds).toBe(24 * 60);
  });

  test('pause and resume keep remaining time', () => {
    const mgr = new PomodoroManager();
    const session = mgr.createSession({ guildId: 'g1', channelId: 't1', hostId: 'u1', hostTag: 'u', focusMin: 1, breakMin: 1 });

    jest.advanceTimersByTime(20_000);
    mgr.pause(session.id);
    const pausedRemaining = mgr.getPublicState(session).remainingSeconds;
    expect(session.phase).toBe('paused-focus');
    expect(pausedRemaining).toBe(40);

    jest.advanceTimersByTime(10_000);
    expect(mgr.getPublicState(session).remainingSeconds).toBe(40);

    mgr.resume(session.id);
    expect(session.phase).toBe('focus');
    jest.advanceTimersByTime(10_000);
    expect(mgr.getPublicState(session).remainingSeconds).toBe(30);
  });

  test('phase end moves to ended state and next starts break then focus', async () => {
    const mgr = new PomodoroManager();
    const session = mgr.createSession({ guildId: 'g1', channelId: 't1', hostId: 'u1', hostTag: 'u', focusMin: 1, breakMin: 1 });

    await jest.advanceTimersByTimeAsync(60_000);
    expect(session.phase).toBe('focus-ended');
    expect(session.running).toBe(false);

    mgr.startNext(session.id);
    expect(session.phase).toBe('break');
    expect(session.running).toBe(true);
    expect(mgr.getPublicState(session).remainingSeconds).toBe(60);

    await jest.advanceTimersByTimeAsync(60_000);
    expect(session.phase).toBe('break-ended');

    mgr.startNext(session.id);
    expect(session.phase).toBe('focus');
    expect(session.cycle).toBe(2);
  });

  test('prevents two active sessions in same guild and validates host secret', () => {
    const mgr = new PomodoroManager();
    const s1 = mgr.createSession({ guildId: 'g1', channelId: 't1', hostId: 'u1', hostTag: 'u' });
    expect(() => mgr.createSession({ guildId: 'g1', channelId: 't2', hostId: 'u2', hostTag: 'u2' })).toThrow(/Já existe/);
    expect(mgr.isHost(s1.id, s1.hostSecret)).toBe(true);
    expect(mgr.isHost(s1.id, 'wrong')).toBe(false);
  });

  test('updates settings and keeps elapsed progress for current phase', () => {
    const mgr = new PomodoroManager();
    const session = mgr.createSession({ guildId: 'g1', channelId: 't1', hostId: 'u1', hostTag: 'u', focusMin: 25, breakMin: 5 });

    jest.advanceTimersByTime(5 * 60_000); // 20 min left
    mgr.updateSettings(session.id, { focusMin: 30, breakMin: 10 });

    const state = mgr.getPublicState(session);
    expect(state.focusMs).toBe(30 * 60_000);
    expect(state.breakMs).toBe(10 * 60_000);
    expect(state.remainingSeconds).toBe(25 * 60); // 30 total - 5 elapsed

  });

  test('stop removes session so a new one can start', () => {
    const mgr = new PomodoroManager();
    const s1 = mgr.createSession({ guildId: 'g1', channelId: 't1', hostId: 'u1', hostTag: 'u' });
    mgr.stop(s1.id);
    expect(mgr.getSession(s1.id)).toBeNull();
    expect(() => mgr.createSession({ guildId: 'g1', channelId: 't1', hostId: 'u1', hostTag: 'u' })).not.toThrow();
  });
});
