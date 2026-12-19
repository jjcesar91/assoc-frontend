// Lettura dei valori di "Importa ricevute" (CSV/XLSX).

// "2.000,00", "2000,00", "€ 10", "2000.5" → numero; null se vuoto o non numerico
export function leggiImporto(v) {
    let s = String(v ?? '').replace(/[€\s]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

// "7/1/26", "07/01/2026", "7-1-2026", "2026-01-07" (giorno prima del mese) → "2026-01-07"; null se non è una data
export function leggiData(v) {
    const s = String(v ?? '').trim().split(/[ T]/)[0];
    let y, m, d;
    let p = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (p) [, y, m, d] = p;
    else {
        p = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
        if (!p) return null;
        [, d, m, y] = p;
        if (y.length === 2) y = `20${y}`;
    }
    const dt = new Date(Date.UTC(+y, +m - 1, +d));
    if (dt.getUTCMonth() !== +m - 1 || dt.getUTCDate() !== +d) return null;
    return dt.toISOString().slice(0, 10);
}

// Excel trasforma "12/2026" nella data 01/12/2026: si ricompone il numero ricevuta
export function leggiNumeroRicevuta(v) {
    const s = String(v ?? '').trim();
    const m = /^(\d{4})-(\d{2})-01$/.exec(s);
    return m ? `${parseInt(m[2], 10)}/${m[1]}` : s;
}

export const rigaValida = (v) => ['', '1', 'true'].includes(String(v ?? '').trim().toLowerCase());
