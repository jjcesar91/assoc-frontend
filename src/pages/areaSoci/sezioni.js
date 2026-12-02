// Sezioni ("app") dell'Area Soci e regole di visibilità.
//
// Regole:
//   - Negozio: solo per i soci persona fisica e solo se la società ha almeno un
//     prodotto visibile e vendibile online (il catalogo arriva già filtrato dal
//     backend, che applica le stesse regole e rifiuta gli ordini dei soci
//     associazione).
//   - Corsi: solo per i soci persona fisica e solo se la società ha almeno un
//     corso configurato.
//   - Le altre sezioni sono sempre disponibili.
//
// Finché i dati necessari a decidere non sono arrivati la sezione è "in attesa":
// la home mostra un segnaposto e l'accesso diretto via URL aspetta invece di
// rimandare alla home.

export const SEZIONI = [
    { key: 'abbonamenti', label: 'Abbonamenti', colore: 'primary' },
    { key: 'corsi', label: 'Corsi', colore: 'success' },
    { key: 'negozio', label: 'Negozio', colore: 'warning' },
    { key: 'ricevute', label: 'Le mie ricevute', colore: 'info' },
    { key: 'comunicazioni', label: 'Comunicazioni', colore: 'maschile' },
    { key: 'profilo', label: 'Il mio profilo', colore: 'femminile' },
    { key: 'aiuto', label: 'Aiuto', colore: 'neutral' },
];

export const isSocioAssociazione = (socio) => socio?.tipo_socio === 'associazione';

// stato: { socio, catalogo, corsiSocieta, loading: { socio, catalogo, corsiSocieta } }
// → { [key]: 'visibile' | 'nascosta' | 'in_attesa' }
export function statoSezioni({ socio, catalogo, corsiSocieta, loading = {} }) {
    const stato = {};
    for (const s of SEZIONI) stato[s.key] = 'visibile';

    // Senza anagrafica non si sa se il socio è un'associazione
    if (loading.socio) {
        stato.negozio = 'in_attesa';
        stato.corsi = 'in_attesa';
        return stato;
    }
    const associazione = isSocioAssociazione(socio);

    if (associazione) stato.negozio = 'nascosta';
    else if (loading.catalogo) stato.negozio = 'in_attesa';
    else stato.negozio = (catalogo || []).length > 0 ? 'visibile' : 'nascosta';

    if (associazione) stato.corsi = 'nascosta';
    else if (loading.corsiSocieta) stato.corsi = 'in_attesa';
    else stato.corsi = (corsiSocieta || []).length > 0 ? 'visibile' : 'nascosta';

    return stato;
}
