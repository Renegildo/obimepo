import { jest } from '@jest/globals';

import { HubmepApi } from '../domain/hubmep/hubmepApi.js';
import { normalizeName, mergeAwards } from '../domain/medalhas/awardUtils.js';

describe('HubmepApi', () => {
  const originalFetch = global.fetch;
  const originalKey = process.env.HUBMEP_API_KEY;

  beforeEach(() => {
    process.env.HUBMEP_API_KEY = 'test-key';
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.HUBMEP_API_KEY;
    else process.env.HUBMEP_API_KEY = originalKey;
    jest.restoreAllMocks();
  });

  test('searchPremiados builds URL and sends X-Api-Key', async () => {
    const payload = { data: [{ id: 'abc', nome: 'Ana' }], meta: { total: 1, pagina: 1, por_pagina: 20, paginas: 1 } };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => payload,
    });

    const result = await HubmepApi.searchPremiados('Ana', { modo: 'auto', pagina: 2 });

    const [url, options] = global.fetch.mock.calls[0];
    expect(url.toString()).toBe('https://hubmep.denoyr.com/api/v1/premiados?nome=Ana&modo=auto&pagina=2');
    expect(options.headers['X-Api-Key']).toBe('test-key');
    expect(result.total).toBe(1);
    expect(result.premiados[0].id).toBe('abc');
  });

  test('getPremiado encodes id and returns data', async () => {
    const payload = { data: { id: 'a/b', nome: 'Ana', premiacoes: [] } };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => payload,
    });

    const result = await HubmepApi.getPremiado('a/b');
    const [url] = global.fetch.mock.calls[0];
    expect(url.toString()).toBe('https://hubmep.denoyr.com/api/v1/premiados/a%2Fb');
    expect(result.nome).toBe('Ana');
  });

  test('throws friendly error on 401', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: async () => ({ message: 'Chave incorreta.' }),
    });

    await expect(HubmepApi.searchPremiados('Ana')).rejects.toThrow(/Chave incorreta|Chave de API inválida/);
  });

  test('mergeAwards treats Único, OBI Iniciação and level prefixes as duplicates', () => {
    const hubmep = [
      { olimpiada: 'IMO', medalha: 'Prata', ano: 2026, nivel: 'Único' },
      { olimpiada: 'OBI', medalha: 'Ouro', ano: 2023, nivel: 'J' },
      { olimpiada: 'OBI Iniciação', medalha: 'Prata', ano: 2022, nivel: 'Nível 2' },
      { olimpiada: 'CONE SUL', medalha: 'Ouro', ano: 2024, nivel: 'Único' },
    ];
    const medalhas = [
      { olimpiada: 'IMO', medalha: 'Prata', ano: 2026, nivel: '' },
      { olimpiada: 'OBI', medalha: 'Ouro', ano: 2023, nivel: 'Programação Nível Júnior' },
      { olimpiada: 'OBI', medalha: 'Prata', ano: 2022, nivel: 'Iniciação Nível 2' },
      { olimpiada: 'CONESUL', medalha: 'Ouro', ano: 2024, nivel: '' },
    ];

    const merged = mergeAwards(hubmep, medalhas);
    expect(merged).toHaveLength(4);
    expect(merged.map((a) => `${a.olimpiada}|${a.ano}|${a.medalha}`)).toEqual([
      'IMO|2026|Prata',
      'CONE SUL|2024|Ouro',
      'OBI|2023|Ouro',
      'OBI Iniciação|2022|Prata',
    ]);
  });

  test('mergeAwards prefers Hubmep and excludes medalhas duplicates', () => {
    const hubmep = [
      { olimpiada: 'OBMEP', medalha: 'Ouro', ano: 2024, nivel: 'Nível 3' },
      { olimpiada: 'OBF', medalha: 'Prata', ano: 2023, nivel: '9º Ensino Fundamental' },
    ];
    const medalhas = [
      { olimpiada: 'OBMEP', medalha: 'Ouro', ano: 2024, nivel: '3' },
      { olimpiada: 'APMO', medalha: 'Prata', ano: 2026, nivel: '' },
    ];

    const merged = mergeAwards(hubmep, medalhas);
    expect(merged).toHaveLength(3);
    expect(merged.map((a) => a.olimpiada)).toEqual(['APMO', 'OBMEP', 'OBF']);
    expect(normalizeName(merged[0].olimpiada)).toBe('apmo');
  });
});