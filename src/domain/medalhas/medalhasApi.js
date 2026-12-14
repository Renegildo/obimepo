const BASE_URL = 'https://medalhas.online/api/v1';
const USER_AGENT = 'obimepo-bot/1.0 (+https://github.com/renegildo/obimepo)';

async function request(path, params = {}) {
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
                'User-Agent': USER_AGENT,
            },
        });
    } catch (error) {
        throw new Error('Não foi possível conectar ao medalhas.online. Tente novamente em instantes.');
    }

    let data = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        data = await response.json().catch(() => null);
    }

    if (response.ok) {
        return data;
    }

    if (response.status === 400) {
        const message = data?.erro || 'Consulta inválida.';
        throw new Error(`Erro na consulta: ${message}`);
    }

    if (response.status === 404) {
        return null;
    }

    if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after');
        const wait = retryAfter ? ` Tente novamente em ~${retryAfter}s.` : ' Tente novamente em instantes.';
        throw new Error(`Limite de consultas do medalhas.online atingido.${wait}`);
    }

    if (response.status === 503) {
        throw new Error('O medalhas.online está ocupado no momento. Tente novamente em instantes.');
    }

    const message = data?.erro || `HTTP ${response.status}`;
    throw new Error(`Erro ao consultar medalhas.online: ${message}`);
}

export class MedalhasApi {
    static async searchAlunos(nome, options = {}) {
        const data = await request('/alunos', {
            nome,
            premiacoes: options.premiacoes ?? 0,
            limite: options.limite ?? 5,
            uf: options.uf,
            metodo: options.metodo ?? 'impa',
        });

        if (!data) {
            return { total: 0, alunos: [] };
        }

        return {
            total: data.total ?? 0,
            alunos: Array.isArray(data.alunos) ? data.alunos : [],
            metodo: data.metodo,
        };
    }

    static async getAluno(id) {
        const encodedId = encodeURIComponent(id);
        return await request(`/alunos/${encodedId}`);
    }
}

export const medalhasApi = {
    searchAlunos: MedalhasApi.searchAlunos.bind(MedalhasApi),
    getAluno: MedalhasApi.getAluno.bind(MedalhasApi),
};
