import { CalendarDays, CreditCard } from 'lucide-react';
import { SectionCard, StatusBadge } from './ui';
import { formatDateIT, euro } from './formato';

// Abbonamenti del socio: l'ultimo pagato per ciascun prodotto, con lo stato
// della scadenza (scaduto / in scadenza / regolare).
export default function SezioneAbbonamenti({ abbonamenti, loading }) {
    return (
        <SectionCard
            icon={<CreditCard size={20} />}
            title="I miei abbonamenti"
            count={abbonamenti.length}
            loading={loading}
            emptyMsg="Nessun abbonamento attivo al momento."
        >
            <div className="sd-list">
                {abbonamenti.map(abb => (
                    <div key={abb.productId} className="sd-list-item">
                        <div className="sd-list-item-main">
                            <div className="sd-list-item-title">{abb.productName}</div>
                            <div className="sd-list-item-meta">
                                <CalendarDays size={13} />
                                {abb.dataPagamento ? `Pagato il ${formatDateIT(abb.dataPagamento)}` : ''}
                                {abb.dataScadenza ? ` · Scade il ${formatDateIT(abb.dataScadenza)}` : ''}
                            </div>
                        </div>
                        <div className="sd-list-item-right">
                            <StatusBadge status={abb.stato} />
                            {abb.importo != null && <span className="sd-amount">{euro(abb.importo)}</span>}
                        </div>
                    </div>
                ))}
            </div>
        </SectionCard>
    );
}
