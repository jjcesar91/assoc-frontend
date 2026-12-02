import { useMemo } from 'react';
import { BookOpen, CalendarDays, Clock, MapPin, UserCheck, CheckCircle } from 'lucide-react';
import { getOrari, computeOraFine } from '../../utils/corsoUtils';
import { SectionCard } from './ui';
import { GIORNI_SETTIMANA, formatDateIT } from './formato';

// Corsi: quelli a cui il socio è iscritto e l'orario settimanale di tutti i
// corsi della società (sola consultazione: l'iscrizione la fa l'associazione).

const nomeCorso = (c) => c?.attivita?.descrizione || c?.descrizione || 'Corso';
const istruttore = (c) => (c?.staff ? [c.staff.nome, c.staff.cognome].filter(Boolean).join(' ') : '');
const luogo = (c) => [c?.struttura?.descrizione, c?.area?.descrizione].filter(Boolean).join(' · ');
const orario = (o) => {
    const fine = o.durataMinuti ? computeOraFine(o.oraInizio, o.durataMinuti) : '';
    return fine ? `${o.oraInizio} – ${fine}` : o.oraInizio;
};

const CorsoCard = ({ iscrizione }) => {
    const c = iscrizione.corso;
    if (!c) return null;
    const colore = c.attivita?.colore || 'var(--success)';
    const orari = getOrari(c);
    const nota = c.note || iscrizione.note;
    return (
        <div className="sd-corso-card">
            <div className="sd-corso-color-bar" style={{ background: colore }} />
            <div className="sd-corso-content">
                <div className="sd-corso-top">
                    <span className="sd-corso-nome">{nomeCorso(c)}</span>
                    {[...new Set(orari.map(o => o.giorno))].map(g => (
                        <span
                            key={g}
                            className="sd-corso-giorno-badge"
                            style={{ background: `${colore}18`, color: colore, borderColor: `${colore}40` }}
                        >
                            {GIORNI_SETTIMANA[g]}
                        </span>
                    ))}
                </div>
                <div className="sd-corso-details">
                    {orari.filter(o => o.oraInizio).map((o, i) => (
                        <div className="sd-corso-detail" key={i}>
                            <Clock size={13} />
                            <span>{GIORNI_SETTIMANA[o.giorno]} {orario(o)}</span>
                        </div>
                    ))}
                    {luogo(c) && <div className="sd-corso-detail"><MapPin size={13} /><span>{luogo(c)}</span></div>}
                    {istruttore(c) && <div className="sd-corso-detail"><UserCheck size={13} /><span>{istruttore(c)}</span></div>}
                    {iscrizione.dataIscrizione && (
                        <div className="sd-corso-detail">
                            <CalendarDays size={13} />
                            <span>Iscritto dal {formatDateIT(iscrizione.dataIscrizione)}</span>
                        </div>
                    )}
                </div>
                {nota && <div className="sd-corso-note">{nota}</div>}
            </div>
        </div>
    );
};

export default function SezioneCorsi({ corsiIscritto, corsiSocieta, loadingIscritto, loadingSocieta }) {
    const iscrittoA = useMemo(
        () => new Set(corsiIscritto.map(i => i.corsoId ?? i.corso?.id)),
        [corsiIscritto]
    );

    // Orario settimanale: una riga per ogni orario di ogni corso, per giorno
    const perGiorno = useMemo(() => {
        const giorni = GIORNI_SETTIMANA.map(() => []);
        for (const c of corsiSocieta) {
            for (const o of getOrari(c)) {
                if (o.oraInizio && giorni[o.giorno]) giorni[o.giorno].push({ corso: c, orario: o });
            }
        }
        giorni.forEach(l => l.sort((a, b) => a.orario.oraInizio.localeCompare(b.orario.oraInizio)));
        return giorni;
    }, [corsiSocieta]);

    return (
        <>
            <SectionCard
                icon={<CheckCircle size={20} />}
                title="I miei corsi"
                count={corsiIscritto.length}
                loading={loadingIscritto}
                emptyMsg="Non sei iscritto a nessun corso al momento. Per iscriverti rivolgiti all'associazione."
            >
                <div className="sd-corsi-list">
                    {corsiIscritto.map(i => <CorsoCard key={i.id || i.corsoId} iscrizione={i} />)}
                </div>
            </SectionCard>

            <SectionCard
                icon={<BookOpen size={20} />}
                title="Orario dei corsi"
                count={corsiSocieta.length}
                loading={loadingSocieta}
                emptyMsg="L'associazione non ha ancora pubblicato corsi."
            >
                <div className="sd-orario">
                    {perGiorno.map((lista, g) => lista.length > 0 && (
                        <div key={g} className="sd-orario-giorno">
                            <div className="sd-orario-giorno-nome">{GIORNI_SETTIMANA[g]}</div>
                            <div className="sd-orario-righe">
                                {lista.map(({ corso, orario: o }, i) => (
                                    <div
                                        key={`${corso.id}-${i}`}
                                        className={`sd-orario-riga${iscrittoA.has(corso.id) ? ' sd-orario-riga--mio' : ''}`}
                                        style={{ '--corso-colore': corso.attivita?.colore || 'var(--success)' }}
                                    >
                                        <span className="sd-orario-ora">{orario(o)}</span>
                                        <span className="sd-orario-corso">
                                            <strong>{nomeCorso(corso)}</strong>
                                            {(luogo(corso) || istruttore(corso)) && (
                                                <span className="sd-muted">
                                                    {[luogo(corso), istruttore(corso)].filter(Boolean).join(' · ')}
                                                </span>
                                            )}
                                        </span>
                                        {iscrittoA.has(corso.id) && <span className="sd-orario-tag">Iscritto</span>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </SectionCard>
        </>
    );
}
