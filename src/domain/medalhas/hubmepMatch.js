import { HubmepApi } from '../hubmep/hubmepApi.js';
import { normalizeName, awardDedupKey } from './awardUtils.js';

function overlapScore(hubmepAwards = [], medalhasAwards = []) {
    const medalhasKeys = new Set(medalhasAwards.map((a) => awardDedupKey(a)));
    let score = 0;
    for (const a of hubmepAwards) {
        if (medalhasKeys.has(awardDedupKey(a))) score += 1;
    }
    return score;
}

export async function getHubmepDetailForName(nome, hubmepSearchCache, medalhasAluno = null) {
    if (!HubmepApi.isConfigured()) {
        return { person: null, warning: null, configured: false };
    }

    const key = normalizeName(nome);
    let candidates = hubmepSearchCache.get(key);
    if (!candidates) {
        const search = await HubmepApi.searchPremiados(nome, { modo: 'auto', pagina: 1 });
        candidates = search.premiados || [];
        hubmepSearchCache.set(key, candidates);
    }

    if (candidates.length === 0) return { person: null, warning: null, configured: true };

    const target = normalizeName(nome);
    const exactNameMatches = candidates.filter((p) => normalizeName(p?.nome) === target);
    const pool = exactNameMatches.length > 0 ? exactNameMatches : candidates;

    if (pool.length === 1) {
        const detail = await HubmepApi.getPremiado(pool[0].id);
        return { person: detail, warning: null, configured: true };
    }

    const medalhasAwards = Array.isArray(medalhasAluno?.premiacoes) ? medalhasAluno.premiacoes : [];
    const details = [];
    for (const candidate of pool.slice(0, 5)) {
        try {
            const detail = await HubmepApi.getPremiado(candidate.id);
            if (detail) details.push(detail);
        } catch {
            // ignore individual failures
        }
    }

    if (details.length === 0) return { person: null, warning: null, configured: true };

    let picked = details[0];
    let bestScore = -1;
    let tied = false;

    for (const d of details) {
        const score = medalhasAwards.length > 0 ? overlapScore(d.premiacoes || [], medalhasAwards) : 0;
        if (score > bestScore) {
            bestScore = score;
            picked = d;
            tied = false;
        } else if (score === bestScore) {
            tied = true;
        }
    }

    let warning = null;
    if (pool.length > 1) {
        if (medalhasAwards.length > 0 && bestScore > 0 && !tied) {
            warning = `Hubmep tem ${pool.length} perfis com esse nome; selecionei o perfil com maior sobreposição de prêmios.`;
        } else {
            warning = `Hubmep tem ${pool.length} perfis com esse nome (sem UF na API); pode haver ambiguidade no match do Hubmep.`;
        }
    }

    return { person: picked, warning, configured: true };
}
