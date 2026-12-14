export function normalizeText(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function normalizeName(value) {
    return normalizeText(value);
}

export function normalizeMedal(value) {
    const v = normalizeText(value);
    if (!v) return '';
    if (v.includes('ouro') || v === 'gold') return 'Ouro';
    if (v.includes('prata') || v === 'silver') return 'Prata';
    if (v.includes('bronze')) return 'Bronze';
    if (v.includes('mencao') || v.includes('honra') || v.includes('honrosa')) return 'Menção Honrosa';
    return String(value).trim();
}

const OLYMPIAD_ALIASES = new Map([
    ['obmep', 'OBMEP'],
    ['obm', 'OBM'],
    ['obi', 'OBI'],
    ['obi iniciacao', 'OBI Iniciação'],
    ['imo', 'IMO'],
    ['oim', 'OIM'],
    ['oimu', 'OIMU'],
    ['imc', 'IMC'],
    ['apmo', 'APMO'],
    ['maio', 'MAIO'],
    ['cone sul', 'CONE SUL'],
    ['conesul', 'CONE SUL'],
    ['egmo', 'EGMO'],
    ['pagmo', 'PAGMO'],
    ['jacob', 'JACOB'],
    ['competicao jacob palis junior de matematica', 'JACOB'],
    ['ompd', 'OMPD'],
    ['omr', 'OMR'],
    ['obf', 'OBF'],
    ['obfep', 'OBFEP'],
    ['obq', 'OBQ'],
    ['omif', 'OMIF'],
    ['tm2', 'TM2'],
    ['mor', 'MOR'],
    ['tbf', 'TBF'],
    ['ipho', 'IPhO'],
    ['ioi', 'IOI'],
    ['icho', 'IChO'],
    ['ciic', 'CIIC'],
    ['oibf', 'OIbF'],
    ['ciim', 'CIIM'],
    ['imcho', 'IMChO'],
    ['omcplp', 'OMCPLP'],
    ['igo', 'IGO'],
    ['imsc', 'IMSC'],
    ['omop', 'OMOP'],
    ['galois', 'GALOIS'],
    ['egoi', 'EGOI'],
    ['ioai', 'IOAI'],
    ['oitm', 'OITM'],
]);

export function normalizeOlympiad(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const key = normalizeText(raw);
    if (OLYMPIAD_ALIASES.has(key)) return OLYMPIAD_ALIASES.get(key);

    if (/^[a-z0-9]{2,12}$/i.test(raw)) return raw.toUpperCase();
    return raw;
}

export function normalizeLevel(value) {
    let raw = String(value || '').trim();
    if (!raw) return '';

    const initialKey = normalizeText(raw);
    // Hubmep uses "Único" for olympiads without levels; medalhas.online leaves it empty.
    if (initialKey === 'unico' || initialKey === 'unica' || initialKey === 'sem nivel') return '';

    raw = raw.replace(/^(Programação|Iniciação)\s*/i, '').trim();
    raw = raw.replace(/^N[íi]vel\s*/i, '').trim();
    const key = normalizeText(raw);
    if (/^\d+$/.test(raw)) return raw;
    if (key === 'j' || key === 'junior' || key === 'jr') return 'Júnior';
    if (key === 's' || key === 'senior' || key === 'sr') return 'Sênior';
    return raw;
}

export function normalizeAward(award) {
    const year = Number(award?.ano ?? award?.year);
    return {
        ano: Number.isFinite(year) ? year : null,
        olimpiada: normalizeOlympiad(award?.olimpiada || award?.sigla),
        olimpiadaNome: String(award?.olimpiada_nome || award?.olimpiadaNome || '').trim(),
        medalha: normalizeMedal(award?.medalha || award?.premio),
        nivel: normalizeLevel(award?.nivel),
        fonte: award?.fonte || award?.source || '',
        fonteNome: award?.fonteNome || award?.sourceName || '',
    };
}

// Dedup-only aliases: keep the original label for display, but treat these as the same olympiad.
const DEDUP_OLYMPIAD_ALIASES = new Map([
    ['obi iniciacao', 'OBI'],
]);

function dedupOlympiad(value) {
    const normalized = normalizeOlympiad(value);
    return DEDUP_OLYMPIAD_ALIASES.get(normalizeText(normalized)) || normalized;
}

export function awardDedupKey(award) {
    const a = normalizeAward(award);
    return [a.ano ?? '', dedupOlympiad(a.olimpiada), a.medalha, a.nivel].join('|').toLowerCase();
}

export function mergeAwards(preferredAwards = [], secondaryAwards = []) {
    const merged = [];
    const seen = new Set();

    for (const award of preferredAwards) {
        const normalized = normalizeAward(award);
        const key = awardDedupKey(normalized);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(normalized);
    }

    for (const award of secondaryAwards) {
        const normalized = normalizeAward(award);
        const key = awardDedupKey(normalized);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(normalized);
    }

    merged.sort((a, b) => {
        const ay = a.ano ?? -1;
        const by = b.ano ?? -1;
        if (by !== ay) return by - ay;
        const ao = a.olimpiada.localeCompare(b.olimpiada);
        if (ao !== 0) return ao;
        return a.medalha.localeCompare(b.medalha);
    });

    return merged;
}

export function countMedals(awards = []) {
    const counts = { ouro: 0, prata: 0, bronze: 0, mencao_honrosa: 0, total: 0 };
    for (const award of awards) {
        const medal = normalizeMedal(award?.medalha || award?.medal);
        if (medal === 'Ouro') counts.ouro += 1;
        else if (medal === 'Prata') counts.prata += 1;
        else if (medal === 'Bronze') counts.bronze += 1;
        else if (medal === 'Menção Honrosa') counts.mencao_honrosa += 1;
        counts.total += 1;
    }
    return counts;
}

export function inferYears(awards = []) {
    const years = awards.map((a) => Number(a?.ano)).filter((n) => Number.isFinite(n));
    if (years.length === 0) return null;
    return { de: Math.min(...years), ate: Math.max(...years) };
}
