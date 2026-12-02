import { AlertTriangle, CheckCircle, Clock } from 'lucide-react';

// Componenti condivisi dalle sezioni dell'Area Soci (helper di formato in ./formato.js).

export const Caricamento = () => (
    <div className="sd-loading">
        <div className="sd-spinner" />
        <span>Caricamento…</span>
    </div>
);

export const SectionCard = ({ icon, title, count, children, loading, emptyMsg }) => (
    <div className="sd-section-card">
        <div className="sd-section-header">
            <div className="sd-section-title">
                <span className="sd-section-icon">{icon}</span>
                <h2>{title}</h2>
                {count > 0 && <span className="sd-count-badge">{count}</span>}
            </div>
        </div>
        <div className="sd-section-body">
            {loading ? <Caricamento /> : count === 0 ? <div className="sd-empty">{emptyMsg}</div> : children}
        </div>
    </div>
);

const BADGE = {
    SCADUTO: { cls: 'danger', icon: <AlertTriangle size={11} /> },
    'IN SCADENZA': { cls: 'warning', icon: <Clock size={11} /> },
    REGOLARE: { cls: 'success', icon: <CheckCircle size={11} /> },
};

export const StatusBadge = ({ status }) => {
    if (!status) return null;
    const b = BADGE[status] || BADGE.REGOLARE;
    return <span className={`sd-status sd-status--${b.cls}`}>{b.icon}{status}</span>;
};
