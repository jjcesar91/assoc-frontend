// Sezioni ("app") dell'Area Soci e regole di visibilità.
//
// Regole:
//   - Negozio: per tutti i soci (persone fisiche e associazioni), solo se la
//     società ha almeno un prodotto visibile e vendibile online (il catalogo
//     arriva già filtrato dal backend).
//   - Corsi: solo per i soci persona fisica (mai per le associazioni) e solo se la società ha almeno un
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

    // Negozio: dipende solo dal catalogo online, per qualunque tipo di socio
    if (loading.catalogo) stato.negozio = 'in_attesa';
    else stato.negozio = (catalogo || []).length > 0 ? 'visibile' : 'nascosta';

    // Corsi: senza anagrafica non si sa se il socio è un'associazione
    if (loading.socio) stato.corsi = 'in_attesa';
    else if (isSocioAssociazione(socio)) stato.corsi = 'nascosta';
    else if (loading.corsiSocieta) stato.corsi = 'in_attesa';
    else stato.corsi = (corsiSocieta || []).length > 0 ? 'visibile' : 'nascosta';

    return stato;
}
