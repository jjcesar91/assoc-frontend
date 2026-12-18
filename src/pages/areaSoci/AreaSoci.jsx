import { useEffect, useMemo, useState } from 'react';
import { Routes, Route, Navigate, Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import {
    LogOut, User, ArrowLeft, ArrowLeftCircle, Activity, ChevronRight,
    CreditCard, BookOpen, ShoppingBag, Receipt, MessageSquare, IdCard, HelpCircle, Repeat,
} from 'lucide-react';
import { SEZIONI, statoSezioni as calcolaStatoSezioni } from './sezioni';
import { useAreaSoci, isRicevutaDaCompletare } from './useAreaSoci';
import { Caricamento } from './ui';
import SezioneAbbonamenti from './SezioneAbbonamenti';
import SezioneCorsi from './SezioneCorsi';
import SezioneNegozio from './SezioneNegozio';
import SezioneRicevute from './SezioneRicevute';
import SezioneComunicazioni from './SezioneComunicazioni';
import SezioneProfilo from './SezioneProfilo';
import SezioneAiuto from './SezioneAiuto';
import SceltaAssociazione from './SceltaAssociazione';
import './AreaSoci.css';

// Area Soci (frontend del socio): una home con le sezioni come "app" da toccare,
// ciascuna su un proprio indirizzo /area-soci/<sezione> (il tasto indietro del
// telefono riporta alla home). Le regole di visibilità stanno in ./sezioni.js.

const ICONE = {
    abbonamenti: CreditCard,
    corsi: BookOpen,
    negozio: ShoppingBag,
    ricevute: Receipt,
    comunicazioni: MessageSquare,
    profilo: IdCard,
    aiuto: HelpCircle,
};

const decodeTokenPayload = () => {
    try {
        const t = localStorage.getItem('token');
        return JSON.parse(atob(t.split('.')[1])) || {};
    } catch { return {}; }
};

// Socio di più associazioni: a ogni login si sceglie quale aprire. La scelta vale
// per la scheda del browser (sessionStorage) e viene azzerata a login e logout (App.jsx).
export const CHIAVE_SCELTA_ASSOCIAZIONE = 'area_soci_associazione_scelta';
const PERCORSO_SCELTA = '/area-soci/associazioni';

const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;

// Sottotitolo e avviso di ciascuna app, calcolati dai dati già caricati
function riepilogo(key, d) {
    switch (key) {
        case 'abbonamenti': {
            if (d.loading.abbonamenti) return {};
            const scaduti = d.abbonamenti.filter(a => a.stato === 'SCADUTO').length;
            const inScadenza = d.abbonamenti.filter(a => a.stato === 'IN SCADENZA').length;
            if (scaduti) return { testo: plurale(scaduti, 'scaduto', 'scaduti'), avviso: 'danger' };
            if (inScadenza) return { testo: `${inScadenza} in scadenza`, avviso: 'warning' };
            return { testo: d.abbonamenti.length ? plurale(d.abbonamenti.length, 'attivo', 'attivi') : 'Nessuno attivo' };
        }
        case 'corsi':
            if (d.loading.corsiIscritto) return {};
            return { testo: d.corsiIscritto.length ? `Iscritto a ${plurale(d.corsiIscritto.length, 'corso', 'corsi')}` : 'Orari dei corsi' };
        case 'negozio':
            return { testo: plurale(d.catalogo.length, 'prodotto', 'prodotti') };
        case 'ricevute': {
            if (d.loading.ricevute) return {};
            const daCompletare = d.ricevute.filter(isRicevutaDaCompletare).length;
            if (daCompletare) return { testo: `${daCompletare} da completare`, avviso: 'warning', badge: daCompletare };
            return { testo: d.ricevute.length ? plurale(d.ricevute.length, 'ricevuta', 'ricevute') : 'Nessuna ricevuta' };
        }
        case 'comunicazioni':
            if (d.loading.comunicazioni) return {};
            return { testo: d.comunicazioni.length ? plurale(d.comunicazioni.length, 'messaggio', 'messaggi') : 'Nessun messaggio' };
        case 'profilo':
            return { testo: 'I tuoi dati' };
        case 'aiuto':
            return { testo: 'Domande frequenti' };
        default:
            return {};
    }
}

function Home({ dati, stato, nome }) {
    const app = SEZIONI.filter(s => stato[s.key] !== 'nascosta');
    return (
        <>
            <div className="sd-welcome">
                <div className="sd-welcome-inner">
                    <h1 className="sd-welcome-title">Ciao, {nome}!</h1>
                    {dati.societa?.denominazione && <p className="sd-welcome-sub">{dati.societa.denominazione}</p>}
                </div>
            </div>
            <main className="sd-main sd-main--home">
                <nav className="sd-apps" aria-label="Sezioni dell'area soci">
                    {app.map(s => {
                        if (stato[s.key] === 'in_attesa') {
                            return <div key={s.key} className="sd-app sd-app--attesa" aria-hidden="true" />;
                        }
                        const Icona = ICONE[s.key];
                        const r = riepilogo(s.key, dati);
                        return (
                            <Link
                                key={s.key}
                                to={`/area-soci/${s.key}`}
                                className={`sd-app sd-app--${s.colore}`}
                                data-testid={`app-${s.key}`}
                            >
                                <span className="sd-app-icona"><Icona size={26} strokeWidth={1.8} /></span>
                                {r.badge > 0 && <span className="sd-app-badge">{r.badge}</span>}
                                <span className="sd-app-nome">{s.label}</span>
                                <span className={`sd-app-info${r.avviso ? ` sd-app-info--${r.avviso}` : ''}`}>
                                    {r.testo ?? ' '}
                                </span>
                                <ChevronRight size={16} className="sd-app-freccia" />
                            </Link>
                        );
                    })}
                </nav>
            </main>
        </>
    );
}

function Sezione({ dati, stato }) {
    const { sezione } = useParams();
    const def = SEZIONI.find(s => s.key === sezione);
    const statoSezione = def ? stato[def.key] : 'nascosta';

    useEffect(() => { window.scrollTo(0, 0); }, [sezione]);

    // Sezione inesistente o non disponibile per questo socio: si torna alla home
    if (statoSezione === 'nascosta') return <Navigate to="/area-soci" replace />;

    const Icona = ICONE[def.key];
    let contenuto;
    if (statoSezione === 'in_attesa') {
        contenuto = <div className="sd-section-card"><div className="sd-section-body"><Caricamento /></div></div>;
    } else {
        switch (def.key) {
            case 'abbonamenti':
                contenuto = <SezioneAbbonamenti abbonamenti={dati.abbonamenti} loading={dati.loading.abbonamenti} />;
                break;
            case 'corsi':
                contenuto = (
                    <SezioneCorsi
                        corsiIscritto={dati.corsiIscritto}
                        corsiSocieta={dati.corsiSocieta}
                        loadingIscritto={dati.loading.corsiIscritto}
                        loadingSocieta={dati.loading.corsiSocieta}
                    />
                );
                break;
            case 'negozio':
                contenuto = (
                    <SezioneNegozio
                        socio={dati.socio}
                        societa={dati.societa}
                        catalogo={dati.catalogo}
                        onRicevutaCreata={dati.ricaricaRicevute}
                    />
                );
                break;
            case 'ricevute':
                contenuto = (
                    <SezioneRicevute
                        ricevute={dati.ricevute}
                        prodotti={dati.prodotti}
                        loading={dati.loading.ricevute}
                        onRicarica={dati.ricaricaRicevute}
                    />
                );
                break;
            case 'comunicazioni':
                contenuto = <SezioneComunicazioni comunicazioni={dati.comunicazioni} loading={dati.loading.comunicazioni} />;
                break;
            case 'profilo':
                contenuto = <SezioneProfilo socio={dati.socio} societa={dati.societa} loading={dati.loading.socio} />;
                break;
            case 'aiuto':
                contenuto = <SezioneAiuto statoSezioni={stato} />;
                break;
            default:
                contenuto = null;
        }
    }

    return (
        <>
            <div className="sd-welcome sd-welcome--sezione">
                <div className="sd-welcome-inner sd-sezione-head">
                    <Link to="/area-soci" className="sd-back" aria-label="Torna alla home">
                        <ArrowLeft size={18} /><span>Home</span>
                    </Link>
                    <h1 className="sd-welcome-title sd-sezione-titolo">
                        <Icona size={22} />{def.label}
                    </h1>
                </div>
            </div>
            <main className="sd-main" data-testid={`sezione-${def.key}`}>{contenuto}</main>
        </>
    );
}

// Contenuto legato al socio della sessione: rimontato (key) al cambio società
function AreaSociContenuto({ socioId, societaIdToken, fallbackNome, onNome }) {
    const dati = useAreaSoci({ socioId, societaIdToken });
    const stato = useMemo(() => calcolaStatoSezioni({
        socio: dati.socio,
        catalogo: dati.catalogo,
        corsiSocieta: dati.corsiSocieta,
        loading: dati.loading,
    }), [dati.socio, dati.catalogo, dati.corsiSocieta, dati.loading]);

    const s = dati.socio;
    const nomeCompleto = s ? ([s.nome, s.cognome].filter(Boolean).join(' ') || s.ragione_sociale || s.email) : '';
    const nomeBreve = s ? (s.nome || s.ragione_sociale || s.email) : '';
    useEffect(() => { onNome(nomeCompleto, s?.sesso); }, [nomeCompleto, s?.sesso, onNome]);

    return (
        <Routes>
            <Route index element={<Home dati={dati} stato={stato} nome={nomeBreve || fallbackNome} />} />
            <Route path=":sezione" element={<Sezione dati={dati} stato={stato} />} />
            <Route path="*" element={<Navigate to="/area-soci" replace />} />
        </Routes>
    );
}

export default function AreaSoci({ onLogout }) {
    const navigate = useNavigate();

    // Payload del token in stato: cambia quando il socio passa a un'altra società.
    const [tokenPayload, setTokenPayload] = useState(decodeTokenPayload);
    const socioId = tokenPayload.socio_ref_id ?? null;
    const fallbackNome = [tokenPayload.nome, tokenPayload.cognome].filter(Boolean).join(' ') || tokenPayload.email || 'Socio';
    const societaIds = Array.isArray(tokenPayload.societaIds) ? tokenPayload.societaIds : [];
    const activeSocietaId = tokenPayload.societaId ?? null;

    const location = useLocation();
    const multiSocieta = societaIds.length > 1;
    const [societaList, setSocietaList] = useState([]);
    const [societaCaricate, setSocietaCaricate] = useState(false);
    const [inApertura, setInApertura] = useState(null);
    const [erroreScelta, setErroreScelta] = useState('');
    const [scelta, setScelta] = useState(() => sessionStorage.getItem(CHIAVE_SCELTA_ASSOCIAZIONE));
    const sceltaFatta = scelta != null && scelta === String(activeSocietaId);
    const inSceltaAssociazione = location.pathname.replace(/\/$/, '') === PERCORSO_SCELTA;
    const [intestazione, setIntestazione] = useState({ nome: '', sesso: null });
    const onNome = useMemo(() => (nome, sesso) => setIntestazione({ nome, sesso }), []);

    // Denominazioni, logo e comune delle società consentite (per la pre-dashboard)
    useEffect(() => {
        if (!multiSocieta) return;
        fetch('/users/api/societa')
            .then(r => (r.ok ? r.json() : []))
            .then(list => setSocietaList(Array.isArray(list) ? list : []))
            .catch(() => {})
            .finally(() => setSocietaCaricate(true));
    }, [multiSocieta]);

    const societaScelta = useMemo(() => {
        const perId = new Map(societaList.map(s => [s.id, s]));
        return societaIds
            .map(id => perId.get(id) || { id })
            .sort((a, b) => (a.denominazione || '').localeCompare(b.denominazione || '', 'it', { sensitivity: 'base' }));
    }, [societaList, societaIds]);

    // Cambio società: riemette il token per la riga socio della società scelta;
    // il contenuto viene rimontato e ricarica i dati del nuovo socio.
    const segnaScelta = (id) => {
        sessionStorage.setItem(CHIAVE_SCELTA_ASSOCIAZIONE, String(id));
        setScelta(String(id));
    };

    const handleScegliAssociazione = async (id) => {
        if (inApertura != null) return;
        setErroreScelta('');
        if (id === activeSocietaId) {
            segnaScelta(id);
            navigate('/area-soci');
            return;
        }
        setInApertura(id);
        try {
            const res = await fetch('/auth/api/switch-societa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ societaId: id }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.accessToken) {
                localStorage.setItem('token', data.accessToken);
                if (data.refreshToken) localStorage.setItem('refresh_token', data.refreshToken);
                segnaScelta(id);
                setTokenPayload(decodeTokenPayload());
                window.dispatchEvent(new Event('session-updated'));
                navigate('/area-soci');
            } else {
                setErroreScelta(data.error || 'Non è stato possibile aprire questa associazione. Riprova.');
            }
        } catch {
            setErroreScelta('Connessione non riuscita: controlla la rete e riprova.');
        } finally {
            setInApertura(null);
        }
    };

    const handleLogout = () => {
        sessionStorage.removeItem(CHIAVE_SCELTA_ASSOCIAZIONE);
        if (onLogout) onLogout();
        else {
            localStorage.removeItem('token');
            localStorage.removeItem('user_role');
            navigate('/login');
        }
    };

    // Impersonazione: se un admin ha effettuato l'accesso "come socio", offriamo il
    // ritorno all'account originale ripristinando il token salvato.
    const isImpersonating = !!localStorage.getItem('impersonate_admin_token');
    const handleStopImpersonate = () => {
        const adminToken = localStorage.getItem('impersonate_admin_token');
        const adminRefreshToken = localStorage.getItem('impersonate_admin_refresh_token') || '';
        const adminRole = localStorage.getItem('impersonate_admin_role') || 'admin';
        const adminFeatures = localStorage.getItem('impersonate_admin_features') || 'null';
        if (!adminToken) return;
        localStorage.setItem('token', adminToken);
        if (adminRefreshToken) localStorage.setItem('refresh_token', adminRefreshToken);
        else localStorage.removeItem('refresh_token');
        localStorage.setItem('user_role', adminRole);
        localStorage.setItem('user_features', adminFeatures);
        localStorage.removeItem('impersonate_admin_token');
        localStorage.removeItem('impersonate_admin_refresh_token');
        localStorage.removeItem('impersonate_admin_role');
        localStorage.removeItem('impersonate_admin_features');
        window.location.href = '/amministrazione/utenti';
    };

    const sesso = intestazione.sesso;

    return (
        <div className="sd-root">
            <header className="sd-header">
                <div className="sd-header-inner">
                    <Link to="/area-soci" className="sd-header-brand">
                        <div className="sd-header-logo"><Activity size={20} color="#fff" /></div>
                        <span className="sd-header-title">Area Soci</span>
                    </Link>

                    <div className="sd-header-user">
                        {multiSocieta && !inSceltaAssociazione && (
                            <Link
                                to={PERCORSO_SCELTA}
                                className="sd-cambia-btn"
                                title="Cambia associazione"
                                aria-label="Cambia associazione"
                                data-testid="cambia-associazione"
                            >
                                <Repeat size={16} />
                                <span>Cambia associazione</span>
                            </Link>
                        )}
                        <Link
                            to="/area-soci/profilo"
                            className="sd-avatar"
                            title="Il mio profilo"
                            style={sesso ? {
                                background: sesso === 'F' ? 'var(--femminile-container)' : 'var(--maschile-container)',
                                color: sesso === 'F' ? 'var(--on-femminile-container)' : 'var(--on-maschile-container)',
                            } : undefined}
                        >
                            <User size={16} />
                        </Link>
                        <span className="sd-username">{intestazione.nome || fallbackNome}</span>
                        {isImpersonating && (
                            <button className="sd-return-btn" onClick={handleStopImpersonate} title="Torna al tuo account">
                                <ArrowLeftCircle size={16} />
                                <span>Torna al tuo account</span>
                            </button>
                        )}
                        <button className="sd-logout-btn" onClick={handleLogout} title="Esci">
                            <LogOut size={16} />
                            <span>Esci</span>
                        </button>
                    </div>
                </div>
            </header>

            <Routes>
                <Route path="associazioni" element={multiSocieta ? (
                    <SceltaAssociazione
                        nome={tokenPayload.nome || fallbackNome}
                        societa={societaScelta}
                        caricamento={!societaCaricate}
                        inApertura={inApertura}
                        errore={erroreScelta}
                        onScegli={handleScegliAssociazione}
                    />
                ) : <Navigate to="/area-soci" replace />} />
                <Route path="*" element={multiSocieta && !sceltaFatta ? <Navigate to={PERCORSO_SCELTA} replace /> : (
                    <AreaSociContenuto
                        key={`${socioId}-${activeSocietaId}`}
                        socioId={socioId}
                        societaIdToken={activeSocietaId}
                        fallbackNome={fallbackNome}
                        onNome={onNome}
                    />
                )} />
            </Routes>
        </div>
    );
}
