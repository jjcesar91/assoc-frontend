import { formatDateIT as formatDateITShared } from '../../utils/dateUtils';

// Helper di formato condivisi dalle sezioni dell'Area Soci.

export const formatDateIT = (str) => (str ? formatDateITShared(str) : '—');

export const euro = (v) => `€ ${Number(v || 0).toFixed(2).replace('.', ',')}`;

export const GIORNI_SETTIMANA = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
