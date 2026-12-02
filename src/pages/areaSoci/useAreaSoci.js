import { useCallback, useEffect, useMemo, useState } from 'react';

// Dati dell'Area Soci per il socio della sessione: un'unica fonte per la home
// (contatori delle "app") e per le sezioni.
//
// La società viene dal token (societaId), con ricaduta su quella dell'anagrafica
// per i vecchi accessi senza societaId: così le chiamate partono in parallelo
// invece di attendere il caricamento del socio.
//
// Il componente che usa l'hook va rimontato (key) al cambio di società: lo stato
// riparte pulito senza reset manuali.

const getJson = (url) => fetch(url)
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null);

const asArray = (v) => (Array.isArray(v) ? v : []);

const computeStatoAbbonamento = (dateStr, giorniAvviso) => {
    if (!dateStr) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const d = new Date(dateStr);
    const limit = new Date(today); limit.setDate(limit.getDate() + (giorniAvviso || 30));
    if (d < today) return 'SCADUTO';
    if (d <= limit) return 'IN SCADENZA';
    return 'REGOLARE';
};

// Ultimo abbonamento pagato per ciascun prodotto di tipo abbonamento, con stato
// della scadenza (giorni di avviso configurati sul prodotto).
export function raggruppaAbbonamenti(payments, products) {
    const subs = asArray(payments).filter(p =>
        !p.stato_pagamento?.startsWith('3.') &&
        parseFloat(p.importo) >= 0 &&
        (p.quote_types || '').split(',').map(t => t.trim()).includes('subscription')
    );

    const prodMap = {};
    asArray(products).forEach(pr => { prodMap[pr.id] = pr; });

    const byProduct = {};
    for (const p of subs) {
        const productId = Array.isArray(p.payment_items)
            ? (p.payment_items.find(i => i.quote_types === 'subscription')?.product_id ?? p.product_id)
            : p.product_id;
        if (!productId) continue;
        (byProduct[productId] ||= []).push(p);
    }

    const ordine = { SCADUTO: 0, 'IN SCADENZA': 1, REGOLARE: 2 };
    return Object.entries(byProduct).map(([pidStr, lista]) => {
        const pid = parseInt(pidStr, 10);
        const prod = prodMap[pid];
        const latest = [...lista].sort((a, b) =>
            new Date(b.data_scadenza_abbonamento || 0) - new Date(a.data_scadenza_abbonamento || 0))[0];
        return {
            productId: pid,
            productName: prod?.description || prod?.nome || latest.quote || 'Abbonamento',
            dataPagamento: latest.data_pagamento,
            dataScadenza: latest.data_scadenza_abbonamento,
            importo: latest.importo,
            stato: computeStatoAbbonamento(latest.data_scadenza_abbonamento, prod?.giorniAvvisoScadenza),
        };
    }).sort((a, b) => (ordine[a.stato] ?? 3) - (ordine[b.stato] ?? 3));
}

// Ricevute del negozio ancora senza quietanza (stessa regola di «Le mie ricevute»)
export const isRicevutaDaCompletare = (o) => !o.ricevuta_uploaded_at && !o.annullato;

export function useAreaSoci({ socioId, societaIdToken }) {
    const [socio, setSocio] = useState(null);
    const [societa, setSocieta] = useState(null);
    const [abbonamenti, setAbbonamenti] = useState([]);
    const [prodotti, setProdotti] = useState([]);
    const [corsiIscritto, setCorsiIscritto] = useState([]);
    const [corsiSocieta, setCorsiSocieta] = useState([]);
    const [catalogo, setCatalogo] = useState([]);
    const [ricevute, setRicevute] = useState([]);
    const [comunicazioni, setComunicazioni] = useState([]);
    const [loading, setLoading] = useState({
        socio: true, abbonamenti: true, corsiIscritto: true, corsiSocieta: true,
        catalogo: true, ricevute: true, comunicazioni: true,
    });
    const fine = useCallback((k) => setLoading(p => ({ ...p, [k]: false })), []);

    const societaId = societaIdToken || socio?.societa_id || null;

    // Anagrafica del socio e comunicazioni ricevute
    useEffect(() => {
        if (!socioId) return;
        getJson(`/users/api/soci/${socioId}`).then(d => { if (d) setSocio(d); }).finally(() => fine('socio'));
        getJson(`/users/api/soci/${socioId}/comunicazioni`)
            .then(d => setComunicazioni(asArray(d)))
            .finally(() => fine('comunicazioni'));
    }, [socioId, fine]);

    // Dati che dipendono dalla società
    useEffect(() => {
        if (!socioId || !societaId) return;

        getJson(`/users/api/societa/${societaId}`).then(d => { if (d) setSocieta(d); });

        Promise.all([
            getJson(`/payments/api?socio_id=${socioId}&societa_id=${societaId}`),
            getJson(`/products/api?societaId=${societaId}`),
        ]).then(([payments, products]) => {
            setProdotti(asArray(products));
            setAbbonamenti(raggruppaAbbonamenti(payments, products));
        }).finally(() => fine('abbonamenti'));

        getJson(`/activities/api/corsi/socio/${socioId}?societaId=${societaId}`)
            .then(d => setCorsiIscritto(asArray(d)))
            .finally(() => fine('corsiIscritto'));

        getJson(`/activities/api/corsi?societaId=${societaId}`)
            .then(d => setCorsiSocieta(asArray(d)))
            .finally(() => fine('corsiSocieta'));

        getJson('/payments/api/socio/catalogo')
            .then(d => setCatalogo(asArray(d)))
            .finally(() => fine('catalogo'));
    }, [socioId, societaId, fine]);

    const ricaricaRicevute = useCallback(() => {
        if (!socioId) return;
        getJson('/payments/api/socio/ordini')
            .then(d => setRicevute(asArray(d)))
            .finally(() => fine('ricevute'));
    }, [socioId, fine]);

    useEffect(() => { ricaricaRicevute(); }, [ricaricaRicevute]);

    // Niente da attendere senza socio nel token, o senza società ricavabile una
    // volta letta l'anagrafica: le relative chiamate non partono mai.
    const statoCaricamento = useMemo(() => {
        if (!socioId) return Object.fromEntries(Object.keys(loading).map(k => [k, false]));
        if (!loading.socio && !societaId) {
            return { ...loading, abbonamenti: false, corsiIscritto: false, corsiSocieta: false, catalogo: false };
        }
        return loading;
    }, [loading, socioId, societaId]);

    return {
        socio, societa, societaId, abbonamenti, prodotti, corsiIscritto, corsiSocieta,
        catalogo, ricevute, comunicazioni, loading: statoCaricamento, ricaricaRicevute,
    };
}
