import { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

// Domande frequenti per i soci. Le FAQ del gestionale (pages/Faq.jsx) parlano
// agli operatori dell'associazione e non vanno mostrate qui.
// `sezione`: la domanda compare solo se quella sezione è visibile al socio.

const DOMANDE = [
    {
        id: 'acquisto',
        sezione: 'negozio',
        domanda: 'Come acquisto un prodotto o un abbonamento?',
        risposta: 'Apri «Negozio», aggiungi al carrello ciò che ti interessa, scegli il conto su cui fare il bonifico e conferma. Riceverai via email le istruzioni per il pagamento.',
    },
    {
        id: 'quietanza',
        domanda: 'Ho fatto il bonifico: cosa devo fare?',
        risposta: 'Apri «Le mie ricevute» e, sulla ricevuta da completare, premi «Carica quietanza» per allegare la ricevuta del bonifico (PDF o foto). Puoi usare anche il link presente nell\'email.',
    },
    {
        id: 'completata',
        domanda: 'Quando la ricevuta risulta completata?',
        risposta: 'Appena carichi la quietanza del pagamento. L\'associazione verifica poi il bonifico e registra la ricevuta.',
    },
    {
        id: 'scadenza',
        sezione: 'abbonamenti',
        domanda: 'Cosa significa «In scadenza» su un abbonamento?',
        risposta: 'L\'abbonamento scade a breve. Per rinnovarlo acquistalo di nuovo dal Negozio, se disponibile, oppure rivolgiti all\'associazione.',
    },
    {
        id: 'corsi',
        sezione: 'corsi',
        domanda: 'Come mi iscrivo a un corso?',
        risposta: 'In «Corsi» trovi l\'orario settimanale di tutti i corsi. L\'iscrizione la registra l\'associazione: contattala indicando il corso che ti interessa.',
    },
    {
        id: 'dati',
        domanda: 'I miei dati non sono corretti: come li modifico?',
        risposta: 'I dati in «Il mio profilo» sono gestiti dall\'associazione: contattala per correggerli.',
    },
    {
        id: 'societa',
        domanda: 'Sono socio di più associazioni: come passo dall\'una all\'altra?',
        risposta: 'Se la tua email è registrata in più associazioni, in alto compare un menu con il loro nome: sceglila per vedere i dati di quell\'associazione.',
    },
    {
        id: 'password',
        domanda: 'Ho dimenticato la password.',
        risposta: 'Chiedi all\'associazione di reimpostarla: ti comunicherà la nuova password di accesso.',
    },
];

export default function SezioneAiuto({ statoSezioni = {} }) {
    const [aperte, setAperte] = useState(() => new Set());
    const toggle = (id) => setAperte(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
    const domande = DOMANDE.filter(d => !d.sezione || statoSezioni[d.sezione] === 'visibile');

    return (
        <div className="sd-section-card">
            <div className="sd-section-header">
                <div className="sd-section-title">
                    <span className="sd-section-icon"><HelpCircle size={20} /></span>
                    <h2>Domande frequenti</h2>
                </div>
            </div>
            <div className="sd-section-body sd-faq">
                {domande.map(d => {
                    const aperta = aperte.has(d.id);
                    return (
                        <div key={d.id} className={`sd-faq-item${aperta ? ' sd-faq-item--aperta' : ''}`}>
                            <button
                                type="button"
                                className="sd-faq-domanda"
                                aria-expanded={aperta}
                                onClick={() => toggle(d.id)}
                            >
                                <span>{d.domanda}</span>
                                <ChevronDown size={16} />
                            </button>
                            {aperta && <div className="sd-faq-risposta">{d.risposta}</div>}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
