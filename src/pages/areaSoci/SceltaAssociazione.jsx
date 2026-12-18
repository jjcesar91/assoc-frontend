import { useState } from 'react';
import { ChevronRight, MapPin } from 'lucide-react';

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

function Logo({ societa }) {
    const [errore, setErrore] = useState(false);
    if (societa.logo_path && !errore) {
        return (
            <span className="sd-assoc-logo sd-assoc-logo--img">
                <img src={`/users/${societa.logo_path}`} alt="" onError={() => setErrore(true)} />
            </span>
        );
    }
    return <span className="sd-assoc-logo" aria-hidden="true">{iniziali(societa.denominazione)}</span>;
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
                                    <button
                                        type="button"
                                        className={`sd-assoc${apertura ? ' sd-assoc--apertura' : ''}`}
                                        onClick={() => onScegli(s.id)}
                                        disabled={inApertura != null}
                                        data-testid={`associazione-${s.id}`}
                                    >
                                        <Logo societa={s} />
                                        <span className="sd-assoc-testo">
                                            <span className="sd-assoc-nome">{s.denominazione || `Associazione ${s.id}`}</span>
                                            {s.comune && (
                                                <span className="sd-assoc-luogo"><MapPin size={13} />{s.comune}</span>
                                            )}
                                        </span>
                                        {apertura
                                            ? <span className="sd-assoc-spinner" role="status" aria-label="Apertura in corso" />
                                            : <ChevronRight size={20} className="sd-assoc-freccia" aria-hidden="true" />}
                                    </button>
                                </li>
                            );
                        })}
                </ul>
            </main>
        </>
    );
}
