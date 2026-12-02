import { useMemo, useState } from 'react';
import { MessageSquare, Mail, Smartphone, ChevronRight, CalendarDays, User, X } from 'lucide-react';
import { formatDateIT as formatDateITShared } from '../../utils/dateUtils';
import { SectionCard } from './ui';

// Comunicazioni (email e SMS) inviate al socio, dalla più recente.

const stripHtml = (html) => (html ? html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '');

const DettaglioModal = ({ comunicazione, onClose }) => {
    const isEmail = comunicazione.tipo === 'EMAIL';
    const data = new Date(comunicazione.data_invio || comunicazione.createdAt);
    return (
        <div className="sd-modal-overlay" onClick={onClose}>
            <div className="sd-modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
                <div className="sd-modal-header">
                    <div className="sd-modal-title">
                        <span className="sd-modal-type-icon" data-type={comunicazione.tipo?.toLowerCase()}>
                            {isEmail ? <Mail size={16} /> : <Smartphone size={16} />}
                        </span>
                        <span>{isEmail ? 'Email' : 'SMS'}</span>
                        {comunicazione.oggetto && <span className="sd-modal-oggetto">{comunicazione.oggetto}</span>}
                    </div>
                    <button className="sd-modal-close" onClick={onClose} aria-label="Chiudi">
                        <X size={20} />
                    </button>
                </div>
                <div className="sd-modal-meta">
                    <span className="sd-modal-meta-item">
                        <CalendarDays size={13} />
                        {formatDateITShared(data)} alle {data.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {comunicazione.mittente_nome && (
                        <span className="sd-modal-meta-item"><User size={13} />{comunicazione.mittente_nome}</span>
                    )}
                </div>
                <div className="sd-modal-body" dangerouslySetInnerHTML={{ __html: comunicazione.testo || '' }} />
            </div>
        </div>
    );
};

export default function SezioneComunicazioni({ comunicazioni, loading }) {
    const [aperta, setAperta] = useState(null);
    const ordinate = useMemo(
        () => [...comunicazioni].sort((a, b) =>
            new Date(b.data_invio || b.createdAt || 0) - new Date(a.data_invio || a.createdAt || 0)),
        [comunicazioni]
    );

    return (
        <>
            <SectionCard
                icon={<MessageSquare size={20} />}
                title="Comunicazioni"
                count={comunicazioni.length}
                loading={loading}
                emptyMsg="Nessuna comunicazione ricevuta."
            >
                <div className="sd-list">
                    {ordinate.map(c => {
                        const isEmail = c.tipo === 'EMAIL';
                        const tipoKey = c.tipo?.toLowerCase() || 'default';
                        const data = c.data_invio || c.createdAt;
                        const preview = stripHtml(c.testo);
                        return (
                            <button
                                type="button"
                                key={c.id}
                                className={`sd-comm-item sd-comm-item--clickable sd-comm-item--${tipoKey}`}
                                onClick={() => setAperta(c)}
                            >
                                <div className="sd-comm-icon-wrap">
                                    {isEmail ? <Mail size={15} /> : <Smartphone size={15} />}
                                </div>
                                <div className="sd-comm-body">
                                    <div className="sd-comm-header-row">
                                        <span className="sd-comm-oggetto">
                                            {c.oggetto || (isEmail ? 'Comunicazione email' : 'Messaggio SMS')}
                                        </span>
                                        <span className={`sd-comm-tipo sd-comm-tipo--${tipoKey}`}>{c.tipo || '—'}</span>
                                        {data && <span className="sd-comm-date">{formatDateITShared(data)}</span>}
                                    </div>
                                    {preview && <div className="sd-comm-testo">{preview}</div>}
                                </div>
                                <ChevronRight size={15} className="sd-comm-chevron" />
                            </button>
                        );
                    })}
                </div>
            </SectionCard>
            {aperta && <DettaglioModal comunicazione={aperta} onClose={() => setAperta(null)} />}
        </>
    );
}
