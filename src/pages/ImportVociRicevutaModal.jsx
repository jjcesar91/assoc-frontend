import React, { useState, useRef, useMemo, useEffect } from 'react';
import { X, Upload, Check, AlertTriangle, ChevronRight, FileText } from 'lucide-react';
import { leggiData, leggiImporto, leggiNumeroRicevuta, rigaValida } from '../utils/importRicevute';
import { formatDateIT } from '../utils/dateUtils';
import { contiPerModalita, contoDopoCambioModalita, contoPredefinito, modalitaDisponibili, modalitaPerConto } from '../utils/modalitaPagamento';

// ---------------------------------------------------------------------------
// Lazy-load xlsx from CDN
// ---------------------------------------------------------------------------
let _xlsxPromise = null;
function loadXlsxFromCdn() {
    if (_xlsxPromise) return _xlsxPromise;
    _xlsxPromise = new Promise((resolve, reject) => {
        if (window.XLSX) { resolve(window.XLSX); return; }
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
        script.onload = () => resolve(window.XLSX);
        script.onerror = () => { _xlsxPromise = null; reject(new Error('Impossibile caricare la libreria XLSX. Verificare la connessione.')); };
        document.head.appendChild(script);
    });
    return _xlsxPromise;
}

// ---------------------------------------------------------------------------
// Normalizza le chiavi del row (gestisce varianti di intestazione)
// ---------------------------------------------------------------------------
function normalizeRow(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
        const key = k.trim().toUpperCase().replace(/\s+/g, ' ');
        if (key === 'NUM RIC' || key === 'NUMRIC' || key === 'NUM_RIC') out['NUM RIC'] = leggiNumeroRicevuta(v);
        else if (key === 'DATA') out['DATA'] = String(v ?? '').trim();
        else if (key === 'INTESTATARIO') out['INTESTATARIO'] = String(v ?? '').trim();
        else if (key === 'QUOTA') out['QUOTA'] = String(v ?? '').trim();
        else if (key === 'IMPORTO') out['IMPORTO'] = String(v ?? '').trim();
        else if (key === 'VALIDO') out['VALIDO'] = String(v ?? '').trim();
    }
    return out;
}

// ---------------------------------------------------------------------------
// Parsing CSV
// ---------------------------------------------------------------------------
function parseCsv(text) {
    const lines = text.split(/\r?\n/);
    const headerIdx = lines.findIndex(l => l.toUpperCase().replace(/\s+/g, ' ').includes('NUM RIC'));
    if (headerIdx < 0) return { error: 'Intestazione non trovata. Il file deve contenere la colonna "NUM RIC".' };

    const sep = ';';
    const headers = lines[headerIdx].split(sep).map(h => h.trim().replace(/^"|"$/g, '').toUpperCase());

    const rawRows = [];
    for (let i = headerIdx + 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = line.split(sep);
        if (cols.length < 4) continue;
        const obj = {};
        headers.forEach((h, j) => {
            obj[h] = (cols[j] || '').trim().replace(/^"|"$/g, '');
        });
        rawRows.push(normalizeRow(obj));
    }

    const rows = rawRows.filter(r => r['NUM RIC']);
    if (rows.length === 0) return { error: 'Nessuna riga valida trovata nel file.' };
    return { rows };
}

// ---------------------------------------------------------------------------
// Parsing XLSX
// ---------------------------------------------------------------------------
async function parseXlsx(file) {
    let XLSX;
    try {
        XLSX = await loadXlsxFromCdn();
    } catch (e) {
        return { error: e.message };
    }
    const buffer = await file.arrayBuffer();
    let workbook;
    try {
        workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    } catch {
        return { error: 'Impossibile leggere il file XLSX.' };
    }

    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const ref = sheet['!ref'];
    if (!ref) return { error: 'Foglio vuoto.' };

    const range = XLSX.utils.decode_range(ref);
    let headerRow = -1;
    for (let r = range.s.r; r <= Math.min(range.e.r, range.s.r + 20); r++) {
        for (let c = range.s.c; c <= range.e.c; c++) {
            const cell = sheet[XLSX.utils.encode_cell({ r, c })];
            if (cell && String(cell.v).toUpperCase().replace(/\s+/g, ' ').includes('NUM RIC')) {
                headerRow = r;
                break;
            }
        }
        if (headerRow >= 0) break;
    }
    if (headerRow < 0) return { error: 'Intestazione non trovata nel foglio XLSX.' };

    const headers = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = sheet[XLSX.utils.encode_cell({ r: headerRow, c })];
        headers.push(cell ? String(cell.v).trim().toUpperCase() : '');
    }

    const rawRows = [];
    for (let r = headerRow + 1; r <= range.e.r; r++) {
        const obj = {};
        headers.forEach((h, j) => {
            const cell = sheet[XLSX.utils.encode_cell({ r, c: range.s.c + j })];
            if (!cell) { obj[h] = ''; return; }
            if (cell.t === 'd') {
                const d = cell.v;
                const dd = String(d.getDate()).padStart(2, '0');
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                obj[h] = `${d.getFullYear()}-${mm}-${dd}`;
                return;
            }
            obj[h] = cell.v != null ? String(cell.v).trim() : '';
        });
        rawRows.push(normalizeRow(obj));
    }

    const rows = rawRows.filter(r => r['NUM RIC']);
    if (rows.length === 0) return { error: 'Nessuna riga valida trovata.' };
    return { rows };
}

// Rimuove il prefisso "- " (trattino e spazio) da un nome prodotto/quota
function stripLeadingDash(s) {
    if (!s) return s;
    return s.replace(/^-\s+/, '');
}

// ---------------------------------------------------------------------------
// Match quota → product (case-insensitive, includes)
// ---------------------------------------------------------------------------
function matchProduct(quota, products) {
    if (!quota || !products?.length) return null;
    const q = stripLeadingDash(quota).toLowerCase().trim();
    // exact match
    const exact = products.find(p => p.description.toLowerCase().trim() === q);
    if (exact) return exact;
    // partial match
    return products.find(p =>
        q.includes(p.description.toLowerCase().trim()) ||
        p.description.toLowerCase().trim().includes(q)
    ) || null;
}

// Inferisce il quote_type dalla descrizione quota (fallback se non c'è match prodotto)
function inferQuoteType(quota) {
    const q = (quota || '').toLowerCase();
    if (q.includes('associat') || q.includes('tesseram')) return 'quota_associativa';
    if (q.includes('abbonamento') || q.includes('quota') || q.includes('corso')) return 'subscription';
    return 'generic';
}

// Ricevute inviate per richiesta durante l'import (l'avanzamento procede a blocchi)
const BLOCCO = 20;

const ESITI = {
    creata: { label: 'Da creare', color: 'var(--success)', bg: 'var(--success-container)' },
    aggiornata: { label: 'Da aggiornare', color: 'var(--primary-hover)', bg: 'var(--info-container)' },
    non_trovata: { label: 'Non presente', color: 'var(--text-secondary)', bg: 'var(--surface-1)' },
    errore: { label: 'Errore', color: 'var(--danger)', bg: 'var(--danger-container)' },
};

// ---------------------------------------------------------------------------
// Step indicator
// ---------------------------------------------------------------------------
const StepBar = ({ step }) => {
    const steps = [
        { n: 1, label: 'Carica file' },
        { n: 2, label: 'Anteprima' },
        { n: 3, label: 'Risultato' },
    ];
    return (
        <div style={{ display: 'flex', alignItems: 'center', padding: '10px 20px', gap: '4px', borderBottom: '1px solid var(--border-color)', background: 'var(--surface-1)' }}>
            {steps.map((s, idx) => (
                <React.Fragment key={s.n}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <div style={{
                            width: '24px', height: '24px', borderRadius: '50%',
                            background: step >= s.n ? 'var(--primary-hover)' : 'var(--border-color)',
                            color: step >= s.n ? '#fff' : 'var(--text-tertiary)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: '700', fontSize: '0.78rem', flexShrink: 0,
                        }}>
                            {step > s.n ? <Check size={12} /> : s.n}
                        </div>
                        <span style={{ fontSize: '0.83rem', color: step >= s.n ? 'var(--primary-hover)' : 'var(--text-tertiary)', fontWeight: step === s.n ? '600' : '400', whiteSpace: 'nowrap' }}>
                            {s.label}
                        </span>
                    </div>
                    {idx < steps.length - 1 && <ChevronRight size={13} style={{ color: 'var(--border-color)', flexShrink: 0 }} />}
                </React.Fragment>
            ))}
        </div>
    );
};

// ---------------------------------------------------------------------------
// Main modal
// ---------------------------------------------------------------------------
const ImportVociRicevutaModal = ({ isOpen, onClose, societaId, onImported }) => {
    const [step, setStep] = useState(1);
    const [rows, setRows] = useState([]);
    const [parseError, setParseError] = useState(null);
    const [products, setProducts] = useState([]);
    // Mappa: numero_ricevuta → { product_id, quote_types } per override manuale per riga del file
    const [productOverrides, setProductOverrides] = useState({});
    const [importing, setImporting] = useState(false);
    const [importProgress, setImportProgress] = useState(null); // { total, current, creati, aggiornati, nonTrovati, errori, logs[], done }
    const [importLogFilters, setImportLogFilters] = useState({ creati: true, aggiornati: true, nonTrovati: true, errori: true });
    const importLogRef = useRef(null);
    const fileInputRef = useRef(null);
    const [dragging, setDragging] = useState(false);
    // Creazione delle ricevute non presenti nel gestionale
    const [creaMancanti, setCreaMancanti] = useState(false);
    const [conti, setConti] = useState([]);
    const [modalita, setModalita] = useState('');
    const [conto, setConto] = useState('');
    // Esito previsto per ogni ricevuta, calcolato dal server senza scrivere nulla
    const [anteprima, setAnteprima] = useState({ loading: false, errore: null, esiti: {} });

    // Raggruppa le righe per NUM RIC
    const groups = useMemo(() => {
        const map = {};
        for (const row of rows) {
            const key = row['NUM RIC'];
            if (!map[key]) map[key] = [];
            map[key].push(row);
        }
        // Restituisce array di { numeroRicevuta, intestatario, data, righe }
        return Object.entries(map).map(([nr, righe]) => ({
            numeroRicevuta: nr,
            intestatario: righe[0]?.['INTESTATARIO'] || '',
            data: righe[0]?.['DATA'] || '',
            righe,
        }));
    }, [rows]);

    // Per ogni riga del file, prova a trovare il prodotto corrispondente
    const rowProducts = useMemo(() => {
        const map = {};
        for (const row of rows) {
            const key = `${row['NUM RIC']}|${row['QUOTA']}`;
            if (!map[key]) {
                map[key] = matchProduct(row['QUOTA'], products);
            }
        }
        return map;
    }, [rows, products]);

    const items = useMemo(() => groups.map(g => ({
        numero_ricevuta: g.numeroRicevuta,
        rows: g.righe.map(row => {
            const key = `${row['NUM RIC']}|${row['QUOTA']}`;
            const prod = productOverrides[key] !== undefined
                ? products.find(p => p.id === productOverrides[key]) || null
                : rowProducts[key];
            const quota = stripLeadingDash(row['QUOTA']);
            return {
                quota,
                importo: leggiImporto(row['IMPORTO']),
                valido: rigaValida(row['VALIDO']) ? 1 : 0,
                product_id: prod?.id || null,
                quote_types: prod?.type || inferQuoteType(quota),
                data: leggiData(row['DATA']),
                intestatario: row['INTESTATARIO'] || null,
            };
        }),
    })), [groups, products, productOverrides, rowProducts]);

    const inviaImport = async (body, signal) => {
        const token = localStorage.getItem('token');
        const res = await fetch('/payments/api/import-voci', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ societa_id: societaId, crea_mancanti: creaMancanti, ...body }),
            signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !Array.isArray(data.esiti)) throw new Error(data.error || 'Errore del server');
        return data.esiti;
    };

    useEffect(() => {
        if (!isOpen || step !== 2 || items.length === 0) return undefined;
        const ctrl = new AbortController();
        setAnteprima(a => ({ ...a, loading: true, errore: null }));
        inviaImport({ items, anteprima: true }, ctrl.signal)
            .then(esiti => {
                if (ctrl.signal.aborted) return;
                setAnteprima({ loading: false, errore: null, esiti: Object.fromEntries(esiti.map(e => [e.numero_ricevuta, e])) });
            })
            .catch(e => {
                if (ctrl.signal.aborted) return;
                setAnteprima({ loading: false, errore: e.message, esiti: {} });
            });
        return () => ctrl.abort();
    }, [isOpen, step, items, creaMancanti, societaId]); // eslint-disable-line react-hooks/exhaustive-deps

    const contaEsiti = (tipo) => Object.values(anteprima.esiti).filter(e => e.esito === tipo).length;
    const daCreare = contaEsiti('creata');
    const daAggiornare = contaEsiti('aggiornata');
    const nonPresenti = contaEsiti('non_trovata');
    const conErrori = contaEsiti('errore');
    const senzaSocio = Object.values(anteprima.esiti).filter(e => e.avviso).length;

    const handleFile = async (file) => {
        setParseError(null);
        setRows([]);
        setProductOverrides({});

        let result;
        const ext = file.name.split('.').pop().toLowerCase();
        if (ext === 'csv' || ext === 'txt') {
            const text = await file.text();
            result = parseCsv(text);
        } else if (ext === 'xlsx' || ext === 'xls') {
            result = await parseXlsx(file);
        } else {
            setParseError('Formato non supportato. Usare CSV o XLSX.');
            return;
        }

        if (result.error) {
            setParseError(result.error);
            return;
        }

        setRows(result.rows);

        // Carica prodotti
        try {
            const res = await fetch(`/products/api?societaId=${societaId}`);
            if (res.ok) setProducts(await res.json());
        } catch (e) {
            console.error('Errore caricamento prodotti', e);
        }

        // Conti per le ricevute da creare: si propone il predefinito
        let lista = [];
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`/payments/api/conti?societa_id=${societaId}`, { headers: { 'Authorization': `Bearer ${token}` } });
            const data = res.ok ? await res.json() : [];
            if (Array.isArray(data)) lista = data;
        } catch (e) {
            console.error('Errore caricamento conti', e);
        }
        setConti(lista);
        const predefinito = contoPredefinito(lista);
        setModalita(modalitaPerConto(predefinito));
        setConto(predefinito?.descrizione || 'CASSA');

        setStep(2);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
    };

    const handleImport = async () => {
        setImporting(true);
        setImportLogFilters({ creati: true, aggiornati: true, nonTrovati: true, errori: true });
        const stato = { total: items.length, current: 0, creati: 0, aggiornati: 0, nonTrovati: 0, errori: 0, logs: [], done: false };
        const pubblica = () => {
            setImportProgress({ ...stato, logs: [...stato.logs] });
            if (importLogRef.current) importLogRef.current.scrollTop = importLogRef.current.scrollHeight;
        };
        pubblica();
        setStep(3);

        const intestatari = Object.fromEntries(groups.map(g => [g.numeroRicevuta, g.intestatario]));
        for (let i = 0; i < items.length; i += BLOCCO) {
            const blocco = items.slice(i, i + BLOCCO);
            let esiti;
            try {
                esiti = await inviaImport({ items: blocco, modalita_pagamento: modalita, conto_destinazione: conto });
            } catch (e) {
                // Senza risposta non si sa se il server ha salvato: lo si dice
                esiti = blocco.map(b => ({ numero_ricevuta: b.numero_ricevuta, esito: 'errore', errore: `${e.message} (verifica in elenco se è stata importata)` }));
            }
            for (const e of esiti) {
                const nome = intestatari[e.numero_ricevuta] ? ` — ${intestatari[e.numero_ricevuta]}` : '';
                const rif = `Ricevuta ${e.numero_ricevuta}${nome}`;
                if (e.esito === 'creata') {
                    stato.creati++;
                    stato.logs.push({ type: 'NEW', message: `${rif}: creata${e.avviso ? ` (${e.avviso})` : ''}` });
                } else if (e.esito === 'aggiornata') {
                    stato.aggiornati++;
                    stato.logs.push({ type: 'OK', message: `${rif}: aggiornata` });
                } else if (e.esito === 'non_trovata') {
                    stato.nonTrovati++;
                    stato.logs.push({ type: 'SKIP', message: `${rif}: non presente nel gestionale, saltata` });
                } else {
                    stato.errori++;
                    stato.logs.push({ type: 'ERR', message: `${rif}: ${e.errore}` });
                }
            }
            stato.current = Math.min(i + BLOCCO, items.length);
            pubblica();
        }

        stato.done = true;
        pubblica();
        if (stato.creati + stato.aggiornati > 0 && onImported) onImported();
        setImporting(false);
    };

    const handleClose = () => {
        setStep(1);
        setRows([]);
        setParseError(null);
        setProducts([]);
        setProductOverrides({});
        setImportProgress(null);
        setImportLogFilters({ creati: true, aggiornati: true, nonTrovati: true, errori: true });
        setCreaMancanti(false);
        setAnteprima({ loading: false, errore: null, esiti: {} });
        onClose();
    };

    if (!isOpen) return null;

    // Numero ricevute con più voci (multi-item)
    const puoImportare = !importing && !anteprima.loading && !anteprima.errore
        && daCreare + daAggiornare > 0 && (!creaMancanti || (modalita && conto));
    const multiItemGroups = groups.filter(g => g.righe.length > 1);

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'rgba(16, 24, 40, 0.45)', backdropFilter: 'blur(2px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
        }}>
            <div style={{
                background: 'var(--surface)', borderRadius: 'var(--radius-lg)',
                width: '900px', maxWidth: '95vw', maxHeight: '90vh',
                display: 'flex', flexDirection: 'column',
                boxShadow: 'var(--shadow-modal)',
                overflow: 'hidden',
            }}>
                {/* Header */}
                <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '16px 20px', borderBottom: '1px solid var(--border-color)', flexShrink: 0,
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <FileText size={20} color="var(--primary-hover)" />
                        <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>Importa ricevute</span>
                    </div>
                    <button onClick={handleClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: '4px' }}>
                        <X size={20} />
                    </button>
                </div>

                <StepBar step={step} />

                {/* Body */}
                <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>

                    {/* ── Step 1: Upload ── */}
                    {step === 1 && (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
                            <p style={{ color: '#555', margin: 0, textAlign: 'center', fontSize: '0.9rem' }}>
                                Carica un file <strong>CSV</strong> o <strong>XLSX</strong> con le colonne:<br />
                                <code style={{ background: 'var(--surface-1)', padding: '2px 6px', borderRadius: '4px' }}>
                                    NUM RIC ; DATA ; INTESTATARIO ; QUOTA ; IMPORTO ; VALIDO
                                </code>
                            </p>
                            <div
                                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                                onDragLeave={() => setDragging(false)}
                                onDrop={handleDrop}
                                onClick={() => fileInputRef.current?.click()}
                                style={{
                                    width: '100%', maxWidth: '480px',
                                    border: `2px dashed ${dragging ? 'var(--primary-hover)' : '#ccc'}`,
                                    borderRadius: '10px',
                                    padding: '40px 20px',
                                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px',
                                    cursor: 'pointer',
                                    background: dragging ? 'var(--info-container)' : 'var(--surface-1)',
                                    transition: 'all 0.2s',
                                }}
                            >
                                <Upload size={36} color={dragging ? 'var(--primary-hover)' : '#aaa'} />
                                <span style={{ color: '#555', fontSize: '0.9rem' }}>
                                    Trascina il file qui oppure <strong style={{ color: 'var(--primary-hover)' }}>clicca per selezionare</strong>
                                </span>
                                <span style={{ color: '#aaa', fontSize: '0.78rem' }}>CSV, XLSX, XLS</span>
                            </div>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".csv,.xlsx,.xls,.txt"
                                style={{ display: 'none' }}
                                onChange={e => { if (e.target.files?.[0]) handleFile(e.target.files[0]); e.target.value = ''; }}
                            />
                            {parseError && (
                                <div style={{ color: 'var(--danger)', background: 'var(--danger-container)', border: '1px solid var(--danger-container)', borderRadius: '8px', padding: '10px 16px', display: 'flex', gap: '8px', alignItems: 'flex-start', maxWidth: '480px', width: '100%' }}>
                                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                                    <span style={{ fontSize: '0.88rem' }}>{parseError}</span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── Step 2: Preview ── */}
                    {step === 2 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            {/* Summary */}
                            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                <div style={{ background: 'var(--success-container)', border: '1px solid var(--success-container)', borderRadius: '8px', padding: '10px 16px', fontSize: '0.88rem' }}>
                                    <strong>{groups.length}</strong> ricevute trovate nel file
                                </div>
                                {multiItemGroups.length > 0 && (
                                    <div style={{ background: 'var(--info-container)', border: '1px solid var(--info-container)', borderRadius: '8px', padding: '10px 16px', fontSize: '0.88rem' }}>
                                        <strong>{multiItemGroups.length}</strong> ricevute con più voci
                                    </div>
                                )}
                                <div style={{ background: 'var(--primary-container)', border: '1px solid var(--primary-container)', borderRadius: '8px', padding: '10px 16px', fontSize: '0.88rem' }}>
                                    <strong>{rows.length}</strong> righe totali
                                </div>
                            </div>

                            <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', fontSize: '0.9rem' }}>
                                    <input type="checkbox" checked={creaMancanti} onChange={e => setCreaMancanti(e.target.checked)} style={{ marginTop: '3px' }} />
                                    <span>
                                        <strong>Crea le ricevute mancanti</strong><br />
                                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.83rem' }}>
                                            Le ricevute non presenti nel gestionale vengono create con numero, data e intestatario del file, ed entrano in Prima Nota.
                                        </span>
                                    </span>
                                </label>
                                {creaMancanti && (
                                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                                        <label style={labelStyle}>
                                            Modalità di pagamento
                                            <select
                                                value={modalita}
                                                onChange={e => { setModalita(e.target.value); setConto(c => contoDopoCambioModalita(conti, c, e.target.value)); }}
                                                style={selectStyle}
                                            >
                                                {modalitaDisponibili(conti, undefined, modalita).map(m => <option key={m} value={m}>{m}</option>)}
                                            </select>
                                        </label>
                                        <label style={labelStyle}>
                                            Conto
                                            <select value={conto} onChange={e => setConto(e.target.value)} style={selectStyle}>
                                                {conti.length === 0 && <option value={conto}>{conto}</option>}
                                                {contiPerModalita(conti, modalita).map(c => <option key={c.id} value={c.descrizione}>{c.descrizione}</option>)}
                                            </select>
                                        </label>
                                        <span style={{ alignSelf: 'flex-end', fontSize: '0.8rem', color: 'var(--text-secondary)', paddingBottom: '8px' }}>
                                            Valgono per tutte le ricevute create.
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div aria-live="polite" style={{ fontSize: '0.88rem' }}>
                                {anteprima.loading ? 'Verifica delle ricevute in corso…' : anteprima.errore ? (
                                    <span style={{ color: 'var(--danger)' }}>Verifica non riuscita: {anteprima.errore}</span>
                                ) : (
                                    <>
                                        <strong>{daCreare}</strong> da creare · <strong>{daAggiornare}</strong> da aggiornare · <strong>{nonPresenti}</strong> non presenti · <strong>{conErrori}</strong> con errori
                                        {senzaSocio > 0 && <> · <strong>{senzaSocio}</strong> senza socio collegato</>}
                                        {nonPresenti > 0 && (
                                            <div style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>
                                                Le ricevute non presenti vengono saltate: per importarle attiva "Crea le ricevute mancanti".
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>

                            <p style={{ margin: 0, fontSize: '0.85rem', color: '#555' }}>
                                Le voci delle ricevute già presenti vengono <strong>sostituite</strong> da quelle del file.
                                Ogni riga è abbinata in automatico a un prodotto del catalogo, modificabile qui sotto.
                                Le righe con <strong>VALIDO=0</strong> vengono ignorate.
                            </p>

                            {/* Table */}
                            <div style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                                    <thead>
                                        <tr style={{ background: 'var(--surface-1)' }}>
                                            <th style={thStyle}>N. Ricevuta</th>
                                            <th style={thStyle}>Esito</th>
                                            <th style={thStyle}>Data</th>
                                            <th style={thStyle}>Intestatario</th>
                                            <th style={thStyle}>Quota</th>
                                            <th style={{ ...thStyle, textAlign: 'right' }}>Importo</th>
                                            <th style={{ ...thStyle, textAlign: 'center' }}>Valido</th>
                                            <th style={thStyle}>Prodotto abbinato</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {groups.map(g => (
                                            g.righe.map((row, rIdx) => {
                                                const key = `${row['NUM RIC']}|${row['QUOTA']}`;
                                                const isValido = rigaValida(row['VALIDO']);
                                                const esito = rIdx === 0 && !anteprima.loading ? anteprima.esiti[g.numeroRicevuta] : null;
                                                const data = leggiData(row['DATA']);
                                                const importo = leggiImporto(row['IMPORTO']);
                                                const autoProduct = rowProducts[key];
                                                const overrideId = productOverrides[key];
                                                const currentProduct = overrideId !== undefined
                                                    ? products.find(p => p.id === overrideId) || null
                                                    : autoProduct;
                                                const isMulti = g.righe.length > 1;

                                                return (
                                                    <tr key={`${g.numeroRicevuta}-${rIdx}`} style={{
                                                        background: !isValido ? 'var(--danger-container)' : (rIdx % 2 === 0 ? '#fff' : 'var(--surface-1)'),
                                                        borderLeft: isMulti ? '3px solid var(--primary-hover)' : '3px solid transparent',
                                                        opacity: isValido ? 1 : 0.55,
                                                    }}>
                                                        <td style={tdStyle}>
                                                            {rIdx === 0 ? (
                                                                <span style={{
                                                                    fontWeight: 600,
                                                                    color: isMulti ? 'var(--primary-hover)' : '#333',
                                                                    fontSize: '0.82rem',
                                                                }}>
                                                                    {g.numeroRicevuta}
                                                                    {isMulti && <span style={{ marginLeft: '4px', fontSize: '0.7rem', background: 'var(--primary-hover)', color: '#fff', borderRadius: '4px', padding: '1px 5px' }}>{g.righe.length} voci</span>}
                                                                </span>
                                                            ) : (
                                                                <span style={{ color: '#bbb', fontSize: '0.75rem' }}>↑</span>
                                                            )}
                                                        </td>
                                                        <td style={{ ...tdStyle, maxWidth: '190px' }}>
                                                            {esito && (
                                                                <>
                                                                    <span style={{ background: ESITI[esito.esito].bg, color: ESITI[esito.esito].color, borderRadius: '4px', padding: '2px 8px', fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                                        {ESITI[esito.esito].label}
                                                                    </span>
                                                                    {(esito.errore || esito.avviso) && (
                                                                        <div style={{ fontSize: '0.72rem', marginTop: '3px', color: esito.errore ? 'var(--danger)' : 'var(--text-secondary)' }}>
                                                                            {esito.errore || esito.avviso}
                                                                        </div>
                                                                    )}
                                                                </>
                                                            )}
                                                        </td>
                                                        <td style={tdStyle}>{data ? formatDateIT(data) : row['DATA']}</td>
                                                        <td style={tdStyle}>{row['INTESTATARIO']}</td>
                                                        <td style={{ ...tdStyle, fontWeight: 500 }}>{row['QUOTA']}</td>
                                                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600 }}>
                                                            {importo === null ? (row['IMPORTO'] || '—') : `${importo.toFixed(2).replace('.', ',')} €`}
                                                        </td>
                                                        <td style={{ ...tdStyle, textAlign: 'center' }}>
                                                            {isValido
                                                                ? <Check size={14} color="var(--success)" />
                                                                : <span style={{ color: 'var(--danger)', fontSize: '0.75rem' }}>skip</span>}
                                                        </td>
                                                        <td style={tdStyle}>
                                                            {isValido ? (
                                                                <select
                                                                    value={overrideId !== undefined ? (overrideId ?? '') : (autoProduct?.id ?? '')}
                                                                    onChange={e => {
                                                                        const val = e.target.value === '' ? null : parseInt(e.target.value, 10);
                                                                        setProductOverrides(prev => ({ ...prev, [key]: val }));
                                                                    }}
                                                                    style={{
                                                                        border: currentProduct ? '1px solid var(--success-container)' : '1px solid var(--border-color)',
                                                                        borderRadius: '4px',
                                                                        padding: '4px 8px',
                                                                        fontSize: '0.8rem',
                                                                        background: currentProduct ? 'var(--primary-container)' : '#fff',
                                                                        color: '#222',
                                                                        height: '30px',
                                                                        maxWidth: '220px',
                                                                        width: '100%',
                                                                        appearance: 'auto',
                                                                        WebkitAppearance: 'menulist',
                                                                    }}
                                                                >
                                                                    <option value="">-- nessun prodotto --</option>
                                                                    {products.map(p => (
                                                                        <option key={p.id} value={p.id}>{p.description}</option>
                                                                    ))}
                                                                </select>
                                                            ) : (
                                                                <span style={{ color: '#aaa', fontSize: '0.75rem' }}>—</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* ── Step 3: Progress + Log ── */}
                    {step === 3 && importProgress && (
                        <div>
                            {!importProgress.done ? (
                                <>
                                    <h3 style={{ margin: '0 0 6px', fontSize: '1.1rem', fontWeight: 600 }}>Importazione in corso…</h3>
                                    <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                        Ricevuta {importProgress.current} di {importProgress.total}
                                    </p>
                                    <div style={{ height: '8px', borderRadius: '4px', backgroundColor: 'var(--border-color)', overflow: 'hidden', marginBottom: '16px' }}>
                                        <div style={{
                                            height: '100%', borderRadius: '4px',
                                            backgroundColor: 'var(--primary-hover)',
                                            width: `${importProgress.total > 0 ? Math.round((importProgress.current / importProgress.total) * 100) : 0}%`,
                                            transition: 'width 0.15s ease',
                                        }} />
                                    </div>
                                    <div style={{ display: 'flex', gap: '24px', fontSize: '0.88rem', marginBottom: '16px' }}>
                                        <span style={{ color: 'var(--success)' }}>+ Create: <strong>{importProgress.creati}</strong></span>
                                        <span style={{ color: 'var(--success)' }}>✓ Aggiornate: <strong>{importProgress.aggiornati}</strong></span>
                                        <span style={{ color: '#888' }}>↷ Non trovate: <strong>{importProgress.nonTrovati}</strong></span>
                                        <span style={{ color: 'var(--danger)' }}>✗ Errori: <strong>{importProgress.errori}</strong></span>
                                    </div>
                                    <div ref={importLogRef} style={{
                                        fontFamily: 'monospace', fontSize: '0.78rem', lineHeight: '1.6',
                                        backgroundColor: 'var(--text-primary)', color: 'var(--border-color)', borderRadius: '6px',
                                        padding: '10px 12px', height: '200px', overflowY: 'auto',
                                        whiteSpace: 'pre-wrap', wordBreak: 'break-all',
                                    }}>
                                        {(importProgress.logs || []).map((l, i) => (
                                            <div key={i} style={{
                                                color: (l.type === 'OK' || l.type === 'NEW') ? 'var(--success)' : l.type === 'ERR' ? 'var(--danger)' : 'var(--text-tertiary)'
                                            }}>
                                                {l.type === 'NEW' ? '[NEW]  ' : l.type === 'OK' ? '[OK]   ' : l.type === 'ERR' ? '[ERR]  ' : '[SKIP] '}{l.message}
                                            </div>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <>
                                    <h3 style={{ margin: '0 0 12px', fontSize: '1.1rem', fontWeight: 600 }}>Importazione completata</h3>
                                    <div style={{ height: '8px', borderRadius: '4px', backgroundColor: 'var(--border-color)', overflow: 'hidden', marginBottom: '14px' }}>
                                        <div style={{ height: '100%', borderRadius: '4px', backgroundColor: 'var(--success)', width: '100%' }} />
                                    </div>
                                    <p style={{ margin: '0 0 8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Clicca per filtrare i log:</p>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px' }}>
                                        <div
                                            onClick={() => setImportLogFilters(f => ({ ...f, creati: !f.creati }))}
                                            style={{
                                                display: 'flex', justifyContent: 'space-between', padding: '8px 12px',
                                                backgroundColor: importLogFilters.creati ? 'var(--success-container)' : 'var(--surface-1)',
                                                borderRadius: '6px', cursor: 'pointer', userSelect: 'none',
                                                border: `2px solid ${importLogFilters.creati ? 'var(--success)' : 'var(--border-color)'}`,
                                                opacity: importLogFilters.creati ? 1 : 0.5, transition: 'all 0.15s',
                                            }}
                                        >
                                            <span style={{ color: 'var(--success)' }}>+ Ricevute create</span>
                                            <strong style={{ color: 'var(--success)' }}>{importProgress.creati}</strong>
                                        </div>
                                        <div
                                            onClick={() => setImportLogFilters(f => ({ ...f, aggiornati: !f.aggiornati }))}
                                            style={{
                                                display: 'flex', justifyContent: 'space-between', padding: '8px 12px',
                                                backgroundColor: importLogFilters.aggiornati ? 'var(--success-container)' : 'var(--surface-1)',
                                                borderRadius: '6px', cursor: 'pointer', userSelect: 'none',
                                                border: `2px solid ${importLogFilters.aggiornati ? 'var(--success)' : 'var(--border-color)'}`,
                                                opacity: importLogFilters.aggiornati ? 1 : 0.5, transition: 'all 0.15s',
                                            }}
                                        >
                                            <span style={{ color: 'var(--success)' }}>✓ Ricevute aggiornate</span>
                                            <strong style={{ color: 'var(--success)' }}>{importProgress.aggiornati}</strong>
                                        </div>
                                        <div
                                            onClick={() => setImportLogFilters(f => ({ ...f, nonTrovati: !f.nonTrovati }))}
                                            style={{
                                                display: 'flex', justifyContent: 'space-between', padding: '8px 12px',
                                                backgroundColor: importLogFilters.nonTrovati ? 'var(--surface-1)' : 'var(--surface-1)',
                                                borderRadius: '6px', cursor: 'pointer', userSelect: 'none',
                                                border: `2px solid ${importLogFilters.nonTrovati ? 'var(--border-color)' : 'var(--border-color)'}`,
                                                opacity: importLogFilters.nonTrovati ? 1 : 0.5, transition: 'all 0.15s',
                                            }}
                                        >
                                            <span style={{ color: '#666' }}>↷ Non presenti nel gestionale (saltate)</span>
                                            <strong style={{ color: '#666' }}>{importProgress.nonTrovati}</strong>
                                        </div>
                                        <div
                                            onClick={() => setImportLogFilters(f => ({ ...f, errori: !f.errori }))}
                                            style={{
                                                display: 'flex', justifyContent: 'space-between', padding: '8px 12px',
                                                backgroundColor: importLogFilters.errori ? 'var(--danger-container)' : 'var(--surface-1)',
                                                borderRadius: '6px', cursor: 'pointer', userSelect: 'none',
                                                border: `2px solid ${importLogFilters.errori ? 'var(--danger-container)' : 'var(--border-color)'}`,
                                                opacity: importLogFilters.errori ? 1 : 0.5, transition: 'all 0.15s',
                                            }}
                                        >
                                            <span style={{ color: 'var(--danger)' }}>✗ Errori</span>
                                            <strong style={{ color: 'var(--danger)' }}>{importProgress.errori}</strong>
                                        </div>
                                    </div>
                                    <div ref={importLogRef} style={{
                                        fontFamily: 'monospace', fontSize: '0.78rem', lineHeight: '1.6',
                                        backgroundColor: 'var(--text-primary)', color: 'var(--border-color)', borderRadius: '6px',
                                        padding: '10px 12px', height: '200px', overflowY: 'auto',
                                        whiteSpace: 'pre-wrap', wordBreak: 'break-all',
                                    }}>
                                        {(importProgress.logs || [])
                                            .filter(l =>
                                                (l.type === 'NEW'  && importLogFilters.creati) ||
                                                (l.type === 'OK'   && importLogFilters.aggiornati) ||
                                                (l.type === 'SKIP' && importLogFilters.nonTrovati)  ||
                                                (l.type === 'ERR'  && importLogFilters.errori)
                                            )
                                            .map((l, i) => (
                                                <div key={i} style={{
                                                    color: (l.type === 'OK' || l.type === 'NEW') ? 'var(--success)' : l.type === 'ERR' ? 'var(--danger)' : 'var(--text-tertiary)'
                                                }}>
                                                    {l.type === 'NEW' ? '[NEW]  ' : l.type === 'OK' ? '[OK]   ' : l.type === 'ERR' ? '[ERR]  ' : '[SKIP] '}{l.message}
                                                </div>
                                            ))
                                        }
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div style={{
                    display: 'flex', justifyContent: 'flex-end', gap: '10px',
                    padding: '14px 20px', borderTop: '1px solid #eee', flexShrink: 0,
                    background: 'var(--surface-1)',
                }}>
                    {step === 1 && (
                        <button onClick={handleClose} style={btnSecondary}>Annulla</button>
                    )}
                    {step === 2 && (
                        <>
                            <button onClick={() => { setStep(1); setRows([]); setParseError(null); }} style={btnSecondary}>
                                Indietro
                            </button>
                            <button
                                onClick={handleImport}
                                disabled={!puoImportare}
                                style={{ ...btnPrimary, opacity: puoImportare ? 1 : 0.6, cursor: puoImportare ? 'pointer' : 'not-allowed' }}
                            >
                                {importing ? 'Importazione in corso…' : `Importa ${daCreare + daAggiornare} ricevute`}
                            </button>
                        </>
                    )}
                    {step === 3 && (
                        <button onClick={handleClose} disabled={!importProgress?.done} style={{ ...btnPrimary, opacity: !importProgress?.done ? 0.4 : 1, cursor: !importProgress?.done ? 'not-allowed' : 'pointer' }}>Chiudi</button>
                    )}
                </div>
            </div>
        </div>
    );
};

const thStyle = {
    padding: '8px 12px',
    textAlign: 'left',
    fontWeight: 600,
    fontSize: '0.78rem',
    color: 'var(--text-secondary)',
    borderBottom: '1px solid var(--border-color)',
    whiteSpace: 'nowrap',
};
const tdStyle = {
    padding: '7px 12px',
    borderBottom: '1px solid var(--surface-1)',
    verticalAlign: 'middle',
};
const labelStyle = { display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' };
const selectStyle = {
    border: '1px solid var(--border-color)', borderRadius: '6px', padding: '6px 10px', minWidth: '200px',
    height: '36px', fontSize: '0.88rem', background: '#fff', color: '#222', appearance: 'auto', WebkitAppearance: 'menulist',
};
const btnPrimary = {
    background: 'var(--primary-hover)', color: '#fff', border: 'none',
    borderRadius: '6px', padding: '8px 20px', fontWeight: 600,
    fontSize: '0.9rem', cursor: 'pointer',
};
const btnSecondary = {
    background: '#fff', color: '#555', border: '1px solid #ddd',
    borderRadius: '6px', padding: '8px 20px', fontWeight: 500,
    fontSize: '0.9rem', cursor: 'pointer',
};

export default ImportVociRicevutaModal;
