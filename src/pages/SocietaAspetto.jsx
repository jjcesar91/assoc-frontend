import React, { useEffect, useMemo, useState } from 'react';
import { Save, RotateCcw, Check } from 'lucide-react';
import { useSocieta } from '../data/SocietaContext';
import { SchedaAssociazione, isColoreValido, testoSuColore, iniziali } from './areaSoci/SceltaAssociazione';
import { ICONE_ASSOCIAZIONE, IconaAssociazione } from './areaSoci/iconeAssociazione';
import './areaSoci/AreaSoci.css';
import './SocietaAspetto.css';

// Configurazione → Frontend Soci: come appare la società nella scelta dell'associazione
// dell'Area Soci (soci iscritti a più associazioni con la stessa email).

const MAX_TESTO = 80;

const COLORI = [
    { hex: '#1e4fa3', nome: 'Blu' },
    { hex: '#0284c7', nome: 'Azzurro' },
    { hex: '#0f766e', nome: 'Verde acqua' },
    { hex: '#15803d', nome: 'Verde' },
    { hex: '#d97706', nome: 'Ambra' },
    { hex: '#ea580c', nome: 'Arancio' },
    { hex: '#dc2626', nome: 'Rosso' },
    { hex: '#9f1239', nome: 'Bordeaux' },
    { hex: '#7c3aed', nome: 'Viola' },
    { hex: '#334155', nome: 'Ardesia' },
];

const valoriDa = (societa) => ({
    colore: societa?.area_soci_colore || '',
    testo: societa?.area_soci_testo || '',
    icona: societa?.area_soci_icona || '',
    mostraLuogo: societa?.area_soci_mostra_luogo !== false,
});

export default function SocietaAspetto() {
    const { selectedSocietaId, societaList, fetchSocieta } = useSocieta();
    const societa = useMemo(
        () => societaList.find(s => String(s.id) === String(selectedSocietaId)) || null,
        [societaList, selectedSocietaId],
    );

    const [valori, setValori] = useState(valoriDa(null));
    const [hexDigitato, setHexDigitato] = useState('');
    const [salvataggio, setSalvataggio] = useState(false);
    const [messaggio, setMessaggio] = useState(null);

    useEffect(() => {
        const v = valoriDa(societa);
        setValori(v);
        setHexDigitato(v.colore);
    }, [societa]);

    const salvati = valoriDa(societa);
    const modificato = valori.colore !== salvati.colore || valori.testo.trim() !== salvati.testo
        || valori.icona !== salvati.icona || valori.mostraLuogo !== salvati.mostraLuogo;
    const hexNonValido = hexDigitato !== '' && !isColoreValido(hexDigitato);

    const scegliColore = (hex) => {
        setValori(v => ({ ...v, colore: hex }));
        setHexDigitato(hex);
        setMessaggio(null);
    };

    const onHex = (e) => {
        let h = e.target.value.trim();
        if (h && !h.startsWith('#')) h = `#${h}`;
        setHexDigitato(h);
        if (h === '' || isColoreValido(h)) setValori(v => ({ ...v, colore: h.toLowerCase() }));
        setMessaggio(null);
    };

    const annulla = () => {
        setValori(salvati);
        setHexDigitato(salvati.colore);
        setMessaggio(null);
    };

    const salva = async () => {
        if (!societa || hexNonValido) return;
        setSalvataggio(true);
        setMessaggio(null);
        try {
            const res = await fetch(`/users/api/societa/${societa.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    area_soci_colore: valori.colore || '',
                    area_soci_testo: valori.testo.trim(),
                    area_soci_icona: valori.icona || '',
                    area_soci_mostra_luogo: valori.mostraLuogo,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || data.message || 'Salvataggio non riuscito.');
            setMessaggio({ tipo: 'ok', testo: 'Aspetto salvato. I soci lo vedranno al prossimo accesso.' });
            fetchSocieta();
        } catch (e) {
            setMessaggio({ tipo: 'errore', testo: e.message || 'Salvataggio non riuscito: controlla la connessione e riprova.' });
        } finally {
            setSalvataggio(false);
        }
    };

    if (!societa) {
        return <div className="asp-pagina"><p className="asp-nota">Seleziona una società per configurarne l'aspetto.</p></div>;
    }

    const anteprima = {
        ...societa,
        area_soci_colore: valori.colore || null,
        area_soci_testo: valori.testo,
        area_soci_icona: valori.icona || null,
        area_soci_mostra_luogo: valori.mostraLuogo,
    };
    const aggiorna = (campo, valore) => { setValori(v => ({ ...v, [campo]: valore })); setMessaggio(null); };
    const nomeMostrato = valori.testo.trim() || societa.denominazione;

    return (
        <div className="asp-pagina">
            <header className="asp-intestazione">
                <h2>Frontend Soci</h2>
                <p>
                    Chi è socio di più associazioni, all'accesso all'Area Soci sceglie quale aprire da un elenco di pulsanti.
                    Qui decidi come appare il pulsante di questa società: <strong>{societa.denominazione}</strong>
                </p>
            </header>

            {messaggio && (
                <div className={`asp-messaggio asp-messaggio--${messaggio.tipo}`} role={messaggio.tipo === 'errore' ? 'alert' : 'status'}>
                    {messaggio.testo}
                </div>
            )}

            <div className="asp-griglia">
                <div className="asp-campi">
                    <div className="asp-campo">
                        <label htmlFor="asp-testo">Testo del pulsante</label>
                        <input
                            id="asp-testo"
                            type="text"
                            className="md-input"
                            value={valori.testo}
                            maxLength={MAX_TESTO}
                            placeholder={societa.denominazione}
                            onChange={(e) => { setValori(v => ({ ...v, testo: e.target.value })); setMessaggio(null); }}
                            aria-describedby="asp-testo-aiuto"
                        />
                        <div id="asp-testo-aiuto" className="asp-aiuto">
                            <span>Lascia vuoto per mostrare il nome della società.</span>
                            <span className="asp-contatore">{valori.testo.length}/{MAX_TESTO}</span>
                        </div>
                    </div>

                    <fieldset className="asp-campo">
                        <legend>Icona</legend>
                        <div className="asp-icone" role="radiogroup" aria-label="Icona del pulsante">
                            <button
                                type="button"
                                role="radio"
                                aria-checked={!valori.icona}
                                className={`asp-icona asp-icona--iniziali${!valori.icona ? ' asp-icona--attiva' : ''}`}
                                onClick={() => aggiorna('icona', '')}
                                title="Nessuna icona: iniziali"
                            >
                                <span aria-hidden="true">{iniziali(nomeMostrato)}</span>
                                <span className="asp-sr">Nessuna icona, mostra le iniziali</span>
                            </button>
                            {ICONE_ASSOCIAZIONE.map(i => {
                                const attiva = valori.icona === i.id;
                                return (
                                    <button
                                        key={i.id}
                                        type="button"
                                        role="radio"
                                        aria-checked={attiva}
                                        className={`asp-icona${attiva ? ' asp-icona--attiva' : ''}`}
                                        onClick={() => aggiorna('icona', i.id)}
                                        title={i.etichetta}
                                    >
                                        <IconaAssociazione id={i.id} size={24} />
                                        <span className="asp-sr">{i.etichetta}</span>
                                    </button>
                                );
                            })}
                        </div>
                        <p className="asp-aiuto">
                            {valori.icona
                                ? `Icona scelta: ${ICONE_ASSOCIAZIONE.find(i => i.id === valori.icona)?.etichetta}. Prende il posto delle iniziali e del logo.`
                                : 'Senza icona il pulsante mostra il logo della società, se caricato, altrimenti le iniziali.'}
                        </p>
                    </fieldset>

                    <div className="asp-campo">
                        <span className="asp-etichetta" id="asp-luogo-label">Posizione</span>
                        <label className="asp-interruttore">
                            <input
                                type="checkbox"
                                role="switch"
                                checked={valori.mostraLuogo}
                                onChange={(e) => aggiorna('mostraLuogo', e.target.checked)}
                                aria-labelledby="asp-luogo-label"
                                aria-describedby="asp-luogo-aiuto"
                            />
                            <span className="asp-interruttore-binario" aria-hidden="true" />
                            <span>Mostra il comune sotto il nome</span>
                        </label>
                        <p id="asp-luogo-aiuto" className="asp-aiuto">
                            {societa.comune
                                ? `Comune in anagrafica: ${societa.comune}.`
                                : 'In anagrafica non è indicato un comune: il pulsante non mostrerà la posizione.'}
                        </p>
                    </div>

                    <fieldset className="asp-campo">
                        <legend>Colore del pulsante</legend>
                        <div className="asp-colori" role="radiogroup" aria-label="Colore del pulsante">
                            <button
                                type="button"
                                role="radio"
                                aria-checked={!valori.colore}
                                className={`asp-colore asp-colore--predefinito${!valori.colore ? ' asp-colore--attivo' : ''}`}
                                onClick={() => scegliColore('')}
                                title="Predefinito (bianco)"
                            >
                                {!valori.colore && <Check size={16} />}
                                <span className="asp-sr">Predefinito</span>
                            </button>
                            {COLORI.map(c => {
                                const attivo = valori.colore === c.hex;
                                return (
                                    <button
                                        key={c.hex}
                                        type="button"
                                        role="radio"
                                        aria-checked={attivo}
                                        className={`asp-colore${attivo ? ' asp-colore--attivo' : ''}`}
                                        style={{ background: c.hex, color: testoSuColore(c.hex) }}
                                        onClick={() => scegliColore(c.hex)}
                                        title={c.nome}
                                    >
                                        {attivo && <Check size={16} />}
                                        <span className="asp-sr">{c.nome}</span>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="asp-personalizzato">
                            <input
                                type="color"
                                aria-label="Scegli un colore personalizzato"
                                value={isColoreValido(valori.colore) ? valori.colore : '#1e4fa3'}
                                onChange={(e) => scegliColore(e.target.value.toLowerCase())}
                            />
                            <input
                                type="text"
                                className={`md-input asp-hex${hexNonValido ? ' asp-hex--errore' : ''}`}
                                value={hexDigitato}
                                onChange={onHex}
                                placeholder="#1e4fa3"
                                maxLength={7}
                                aria-label="Codice colore esadecimale"
                                aria-invalid={hexNonValido}
                            />
                            {valori.colore && (
                                <button type="button" className="asp-link" onClick={() => scegliColore('')}>
                                    <RotateCcw size={14} /> Torna al predefinito
                                </button>
                            )}
                        </div>
                        {hexNonValido && <p className="asp-errore">Usa un codice nel formato #rrggbb, ad esempio #1e4fa3.</p>}
                        <p className="asp-aiuto">Il colore del testo (bianco o scuro) viene scelto da solo per restare leggibile.</p>
                    </fieldset>
                </div>

                <aside className="asp-anteprima" aria-label="Anteprima">
                    <span className="asp-anteprima-titolo">Anteprima</span>
                    <div className="asp-telefono">
                        <div className="asp-telefono-testata">
                            <strong>Scegli l'associazione</strong>
                            <span>Sei socio di più associazioni: tocca quella che vuoi aprire.</span>
                        </div>
                        <div className="asp-telefono-corpo">
                            <SchedaAssociazione societa={anteprima} anteprima />
                            <SchedaAssociazione societa={{ id: 0, denominazione: 'Altra associazione', comune: 'Esempio' }} anteprima />
                        </div>
                    </div>
                </aside>
            </div>

            <div className="asp-azioni">
                <button type="button" className="btn-outlined" onClick={annulla} disabled={!modificato || salvataggio}>
                    Annulla
                </button>
                <button
                    type="button"
                    className="btn-contained"
                    onClick={salva}
                    disabled={!modificato || salvataggio || hexNonValido}
                >
                    <Save size={16} /> {salvataggio ? 'Salvataggio…' : 'Salva aspetto'}
                </button>
            </div>
        </div>
    );
}
