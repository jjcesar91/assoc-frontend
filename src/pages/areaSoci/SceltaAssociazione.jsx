import { useState } from 'react';
import { ChevronRight, MapPin } from 'lucide-react';
import { IconaAssociazione, getIconaAssociazione } from './iconeAssociazione';

// Pre-dashboard dell'Area Soci per chi è socio di più associazioni: una scheda
// per associazione; toccandola si apre la home dell'Area Soci di quella società.

// Parole che non identificano l'associazione (forma giuridica, articoli)
const PAROLE_GENERICHE = new Set([
    'asd', 'aps', 'ssd', 'ets', 'odv', 'onlus', 'srl', 'a.s.d.', 'a.p.s.', 's.s.d.',
    'associazione', 'società', 'societa', 'sportiva', 'dilettantistica', 'circolo',
    'di', 'del', 'della', 'dei', 'e', 'la', 'il', 'lo', 'le', 'gli',
]);

export function iniziali(nome) {
    const parole = String(nome || '')
        .split(/[\s\-–/]+/)
        .map(p => p.replace(/[^\p{L}\p{N}.]/gu, ''))
        .filter(p => p && !PAROLE_GENERICHE.has(p.toLowerCase()) && !/^([a-z]\.)+$/i.test(p));
    const scelte = parole.length ? parole : String(nome || '?').split(/\s+/);
    return scelte.slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';
}

// Priorità: icona scelta in Configurazione → Frontend Soci, poi logo, poi iniziali
function Logo({ societa, nome }) {
    const [errore, setErrore] = useState(false);
    if (getIconaAssociazione(societa.area_soci_icona)) {
        return (
            <span className="sd-assoc-logo sd-assoc-logo--icona" aria-hidden="true">
                <IconaAssociazione id={societa.area_soci_icona} size={30} />
            </span>
        );
    }
    if (societa.logo_path && !errore) {
        return (
            <span className="sd-assoc-logo sd-assoc-logo--img">
                <img src={`/users/${societa.logo_path}`} alt="" onError={() => setErrore(true)} />
            </span>
        );
    }
    return <span className="sd-assoc-logo" aria-hidden="true">{iniziali(nome)}</span>;
}

// Colore del testo leggibile su uno sfondo #rrggbb (contrasto WCAG più alto tra bianco e scuro)
const luminanza = (hex) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const isColoreValido = (hex) => /^#[0-9a-f]{6}$/i.test(hex || '');
export function testoSuColore(hex) {
    const l = luminanza(hex);
    const controBianco = 1.05 / (l + 0.05);
    const controScuro = (l + 0.05) / (luminanza('#1a1a1a') + 0.05);
    return controBianco >= controScuro ? '#ffffff' : '#1a1a1a';
}

// Scheda di un'associazione nella pre-dashboard. Colore e testo sono configurabili
// dalla società in Configurazione → Frontend Soci (area_soci_colore, _testo, _icona, _mostra_luogo).
// Con `anteprima` è solo visiva (pagina di configurazione).
export function SchedaAssociazione({ societa: s, apertura = false, disabled = false, onClick, anteprima = false }) {
    const colore = isColoreValido(s.area_soci_colore) ? s.area_soci_colore : null;
    const testoChiaro = colore && testoSuColore(colore) === '#ffffff';
    const classi = ['sd-assoc'];
    if (colore) classi.push('sd-assoc--colorata', testoChiaro ? 'sd-assoc--su-scuro' : 'sd-assoc--su-chiaro');
    if (apertura) classi.push('sd-assoc--apertura');
    const stile = colore ? { '--assoc-colore': colore, '--assoc-testo': testoSuColore(colore) } : undefined;
    const nome = (s.area_soci_testo || '').trim() || s.denominazione || `Associazione ${s.id}`;
    const contenuto = (
        <>
            <Logo societa={s} nome={nome} />
            <span className="sd-assoc-testo">
                <span className="sd-assoc-nome">{nome}</span>
                {s.comune && s.area_soci_mostra_luogo !== false && <span className="sd-assoc-luogo"><MapPin size={13} />{s.comune}</span>}
            </span>
            {apertura
                ? <span className="sd-assoc-spinner" role="status" aria-label="Apertura in corso" />
                : <ChevronRight size={20} className="sd-assoc-freccia" aria-hidden="true" />}
        </>
    );
    if (anteprima) return <div className={classi.join(' ')} style={stile}>{contenuto}</div>;
    return (
        <button
            type="button"
            className={classi.join(' ')}
            style={stile}
            onClick={onClick}
            disabled={disabled}
            data-testid={`associazione-${s.id}`}
        >
            {contenuto}
        </button>
    );
}

export default function SceltaAssociazione({ societa, caricamento, inApertura, errore, onScegli }) {
    return (
        <>
            <div className="sd-welcome">
                <div className="sd-welcome-inner">
                    <h1 className="sd-welcome-title">Scegli l'associazione</h1>
                    <p className="sd-welcome-sub">Sei socio di più associazioni: tocca quella che vuoi aprire. Puoi cambiarla in qualsiasi momento.</p>
                </div>
            </div>
            <main className="sd-main" data-testid="scelta-associazione">
                {errore && <div className="sd-assoc-errore" role="alert">{errore}</div>}
                <ul className="sd-assoc-lista" aria-busy={caricamento || inApertura != null}>
                    {caricamento
                        ? [0, 1].map(i => <li key={i} className="sd-assoc sd-assoc--attesa" aria-hidden="true" />)
                        : societa.map(s => {
                            const apertura = inApertura === s.id;
                            return (
                                <li key={s.id}>
                                    <SchedaAssociazione
                                        societa={s}
                                        apertura={apertura}
                                        disabled={inApertura != null}
                                        onClick={() => onScegli(s.id)}
                                    />
                                </li>
                            );
                        })}
                </ul>
            </main>
        </>
    );
}
