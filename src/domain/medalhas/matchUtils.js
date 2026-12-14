import { normalizeName } from './awardUtils.js';

export function pickBestMedalhasMatch(nome, alunos = []) {
    const target = normalizeName(nome);
    if (!target || alunos.length === 0) return alunos[0] || null;

    const exact = alunos.find((a) => normalizeName(a?.nome) === target);
    if (exact) return exact;

    const scored = alunos.map((a) => {
        const n = normalizeName(a?.nome);
        let score = 0;
        if (n === target) score += 1000;
        if (n.startsWith(target) || target.startsWith(n)) score += 100;
        if (n.includes(target) || target.includes(n)) score += 50;
        score += Number(a?.medalhas?.total ?? 0);
        return { a, score };
    });
    scored.sort((x, y) => y.score - x.score);
    return scored[0]?.a || alunos[0] || null;
}
