// Importa ricevute: anteprima, creazione delle ricevute mancanti da file Excel, seconda
// importazione senza doppioni. Dati di prova sulla società 2 di dev (anno solare), nell'anno 2098
// (per non toccare la numerazione reale), cancellati alla fine.
const { test, expect } = require('@playwright/test');
const path = require('path');
const XLSX = require(path.join(__dirname, '../../node_modules/xlsx'));
const { login } = require('../helpers/pagine');
const { psql } = require('../helpers/server');

const SOCIETA_ID = 2;
const TS = Date.now();
const NOME = `E2E IMPORT ${TS}`;

function pulisci() {
    const pagamenti = `select id from payments where societa_id = ${SOCIETA_ID} and intestatario like $$E2E IMPORT %$$`;
    psql('payments', `delete from payment_modifiche where payment_id in (${pagamenti})`);
    psql('payments', `delete from payments where id in (${pagamenti})`);
}

function fileExcel() {
    const ws = XLSX.utils.aoa_to_sheet([
        ['NUM RIC', 'DATA', 'INTESTATARIO', 'QUOTA', 'IMPORTO', 'VALIDO'],
        ['', '7/1/98', `${NOME} A`, 'Voce e2e uno', 10, 1],
        ['13/2098', '3/2/98', `${NOME} B`, 'Voce e2e due', '2.000,00', 1],
        ['13/2098', '3/2/98', `${NOME} B`, 'Voce e2e tre', 10.5, 1],
        ['14/2097', '3/2/98', `${NOME} C`, 'Voce e2e due', 5, 1],
    ]);
    // Come fa Excel quando si digita 1/2098: una data (1 gennaio 2098) mostrata come mese/anno
    ws.A2 = { t: 'n', v: (Date.UTC(2098, 0, 1) - Date.UTC(1899, 11, 30)) / 86400000, z: 'm/yyyy' };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ricevute');
    return { name: 'ricevute.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) };
}

async function apriAnteprima(page) {
    await page.goto('/ricevute');
    await page.getByRole('button', { name: 'Importa ricevute', exact: true }).click();
    await page.locator('input[type="file"][accept*=".xlsx"]').setInputFiles(fileExcel());
    await expect(page.getByText('Crea le ricevute mancanti', { exact: true })).toBeVisible();
}

test.describe.serial('Importa ricevute', () => {
    test.beforeAll(pulisci);
    test.afterAll(pulisci);

    test('crea le ricevute mancanti solo con l\'opzione attiva, poi le aggiorna senza doppioni', async ({ page }) => {
        await page.addInitScript(id => localStorage.setItem('selectedSocietaId', String(id)), SOCIETA_ID);
        await login(page, process.env.E2E_SUPERUSER_EMAIL, process.env.E2E_SUPERUSER_PASSWORD);
        await expect(page).not.toHaveURL(/\/login$/);

        await apriAnteprima(page);
        await expect(page.getByText(/0 da creare · 0 da aggiornare · 3 non presenti/)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Importa 0 ricevute' })).toBeDisabled();

        await page.getByRole('checkbox', { name: /Crea le ricevute mancanti/ }).check();
        await expect(page.getByText(/2 da creare · 0 da aggiornare · 0 non presenti · 1 con errori/)).toBeVisible();
        await expect(page.getByText(/atteso 14\/2098/)).toBeVisible();
        await expect(page.getByText('07/01/2098')).toBeVisible();
        await expect(page.getByText('2000,00 €')).toBeVisible();
        const conto = await page.locator('label', { hasText: /^Conto/ }).locator('select').inputValue();
        await page.screenshot({ path: 'test-results/importa-ricevute-anteprima.png' });
        await page.getByRole('button', { name: 'Importa 2 ricevute' }).click();
        await expect(page.getByText('Importazione completata')).toBeVisible();
        await page.screenshot({ path: 'test-results/importa-ricevute-esito.png' });

        const righe = psql('payments', `select numero_ricevuta, data_ricevuta, importo, conto_destinazione, jsonb_array_length(payment_items) from payments where intestatario like $$${NOME}%$$ order by progressivo_stagione`);
        expect(righe.split('\n')).toEqual([`1/2098|2098-01-07|10.00|${conto}|1`, `13/2098|2098-02-03|2010.50|${conto}|2`]);

        await apriAnteprima(page);
        await expect(page.getByText(/0 da creare · 2 da aggiornare · 1 non presenti/)).toBeVisible();
        await page.getByRole('button', { name: 'Importa 2 ricevute' }).click();
        await expect(page.getByText('Importazione completata')).toBeVisible();
        expect(psql('payments', `select count(*) from payments where intestatario like $$${NOME}%$$`)).toBe('2');
    });
});
