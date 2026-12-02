import { IdCard, Building2 } from 'lucide-react';
import { Caricamento } from './ui';
import { formatDateIT } from './formato';
import { isSocioAssociazione } from './sezioni';

// Dati anagrafici del socio in sola lettura: le modifiche passano dall'associazione.

const Riga = ({ label, value }) => (value ? (
    <div className="sd-profilo-riga">
        <dt>{label}</dt>
        <dd>{value}</dd>
    </div>
) : null);

export default function SezioneProfilo({ socio, societa, loading }) {
    if (loading) return <div className="sd-section-card"><div className="sd-section-body"><Caricamento /></div></div>;
    if (!socio) {
        return (
            <div className="sd-section-card">
                <div className="sd-section-body"><div className="sd-empty">Dati del profilo non disponibili.</div></div>
            </div>
        );
    }
    const associazione = isSocioAssociazione(socio);
    const indirizzo = [socio.indirizzo, [socio.cap, socio.comune].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const rappresentante = [socio.nome_rappresentante, socio.cognome_rappresentante].filter(Boolean).join(' ');

    return (
        <div className="sd-section-card">
            <div className="sd-section-header">
                <div className="sd-section-title">
                    <span className="sd-section-icon">{associazione ? <Building2 size={20} /> : <IdCard size={20} />}</span>
                    <h2>I miei dati</h2>
                </div>
            </div>
            <div className="sd-section-body">
                <dl className="sd-profilo">
                    {associazione ? (
                        <>
                            <Riga label="Denominazione" value={socio.ragione_sociale} />
                            <Riga label="Partita IVA" value={socio.partita_iva} />
                            <Riga label="Rappresentante" value={rappresentante} />
                            <Riga label="PEC" value={socio.pec} />
                        </>
                    ) : (
                        <>
                            <Riga label="Nome" value={[socio.nome, socio.cognome].filter(Boolean).join(' ')} />
                            <Riga label="Data di nascita" value={socio.data_nascita ? formatDateIT(socio.data_nascita) : ''} />
                            <Riga label="Luogo di nascita" value={socio.luogo_nascita} />
                        </>
                    )}
                    <Riga label="Codice fiscale" value={socio.codice_fiscale} />
                    <Riga label="Email" value={socio.email} />
                    <Riga label="Telefono" value={socio.telefono} />
                    <Riga label="Indirizzo" value={indirizzo} />
                    <Riga label="Tessera" value={socio.tessera_societa} />
                    <Riga label="Socio dal" value={socio.data_ammissione ? formatDateIT(socio.data_ammissione) : ''} />
                    {!associazione && (
                        <Riga
                            label="Certificato medico"
                            value={socio.scadenza_certificato ? `Scade il ${formatDateIT(socio.scadenza_certificato)}` : ''}
                        />
                    )}
                    <Riga label="Associazione" value={societa?.denominazione} />
                </dl>
                <p className="sd-muted sd-profilo-nota">
                    Se qualche dato non è corretto, contatta l'associazione per farlo aggiornare.
                </p>
            </div>
        </div>
    );
}
