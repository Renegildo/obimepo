import { jest } from '@jest/globals';

import { MedalhasApi } from '../domain/medalhas/medalhasApi.js';

describe('MedalhasApi', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('searchAlunos builds the expected URL and returns alunos', async () => {
    const payload = { total: 1, alunos: [{ id: 'A|SP', nome: 'Aluno Teste' }], metodo: 'impa' };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => payload,
    });

    const result = await MedalhasApi.searchAlunos('Aluno Teste', { limite: 3 });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url.toString()).toBe('https://medalhas.online/api/v1/alunos?nome=Aluno+Teste&premiacoes=0&limite=3&metodo=impa');
    expect(options.headers.Accept).toBe('application/json');
    expect(result.total).toBe(1);
    expect(result.alunos[0].nome).toBe('Aluno Teste');
  });

  test('searchAlunos returns empty result on 404', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: { get: () => 'application/json' },
      json: async () => ({ erro: 'nao encontrado' }),
    });

    const result = await MedalhasApi.searchAlunos('ninguém');
    expect(result).toEqual({ total: 0, alunos: [] });
  });

  test('getAluno requests the encoded aluno endpoint', async () => {
    const payload = { aluno: { id: 'ERICK AKIRA KOGA|SP', nome: 'Erick Akira Koga' } };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => payload,
    });

    const result = await MedalhasApi.getAluno('ERICK AKIRA KOGA|SP');

    const [url] = global.fetch.mock.calls[0];
    expect(url.toString()).toBe('https://medalhas.online/api/v1/alunos/ERICK%20AKIRA%20KOGA%7CSP');
    expect(result.aluno.nome).toBe('Erick Akira Koga');
  });
});
