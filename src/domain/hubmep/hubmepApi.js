const BASE_URL = 'https://hubmep.denoyr.com/api/v1';

function getApiKey() {
    return process.env.HUBMEP_API_KEY || '';
}

async function request(path, params = {}) {
    const apiKey = getApiKey();
    if (!apiKey) {
        const err = new Error('HUBMEP_API_KEY não configurada.');
        err.code = 'HUBMEP_NO_KEY';
        throw err;
    }

    const url = new URL(BASE_URL + path);
    for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null || value === '') continue;
        url.searchParams.set(key, String(value));
    }

    let response;
    try {
        response = await fetch(url, {
            headers: {
                'Accept': 'application/json',
                'X-Api-Key': apiKey,
            },
        });
    } catch {
        throw new Error('Não foi possível conectar ao Hubmep. Tente novamente em instantes.');
    }

    let data = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        data = await response.json().catch(() => null);
    }

    if (response.ok) {
        return data;
    }

    if (response.status === 400 || response.status === 422) {
        const message = data?.message || 'Consulta inválida.';
        throw new Error(`Erro na consulta ao Hubmep: ${message}`);
    }

    if (response.status === 401 || response.status === 403) {
        const message = data?.message || 'Chave de API inválida ou sem permissão.';
        throw new Error(`Erro de autenticação no Hubmep: ${message}`);
    }

    if (response.status === 404) {
        return null;
    }

    if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after');
        const wait = retryAfter ? ` Tente novamente em ~${retryAfter}s.` : ' Tente novamente em instantes.';
        throw new Error(`Limite de consultas do Hubmep atingido.${wait}`);
    }

    if (response.status === 503) {
        throw new Error('O Hubmep está ocupado no momento. Tente novamente em instantes.');
    }

    const message = data?.message || `HTTP ${response.status}`;
    throw new Error(`Erro ao consultar Hubmep: ${message}`);
}

export class HubmepApi {
    static isConfigured() {
        return Boolean(getApiKey());
    }

    static async searchPremiados(nome, options = {}) {
        const data = await request('/premiados', {
            nome,
            modo: options.modo ?? 'auto',
            pagina: options.pagina ?? 1,
        });

        if (!data) return { total: 0, premiados: [] };

        return {
            total: data.meta?.total ?? (data.data?.length ?? 0),
            premiados: Array.isArray(data.data) ? data.data : [],
            meta: data.meta,
        };
    }

    static async getPremiado(id) {
        const encodedId = encodeURIComponent(id);
        const data = await request(`/premiados/${encodedId}`);
        if (!data) return null;
        return data.data ?? null;
    }
}
