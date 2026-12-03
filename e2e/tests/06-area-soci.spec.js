// Area Soci (frontend del socio): home ad "app", visibilità di Negozio e Corsi,
// sezioni, acquisto con bonifico, soci di tipo associazione (negozio sì, corsi no) e
// isolamento dei dati fra soci. Dati di prova sulla società 1 di dev, cancellati
// alla fine anche se un test fallisce.
const { test, expect, request: pwRequest } = require('@playwright/test');
const crypto = require('crypto');
const { login } = require('../helpers/pagine');
const { psql } = require('../helpers/server');

const SOCIETA_ID = 1;
const TS = Date.now();
const PASSWORD = `E2e-${crypto.randomBytes(9).toString('base64url')}`;
const PF = {
    email: `e2e.areasoci.pf.${TS}@example.com`,
    nome: 'MARIO',
    cognome: `E2EAREASOCI${TS}`,
    codice_fiscale: `E2EPF${String(TS).slice(-11)}`,
};
const ASS = {
    email: `e2e.areasoci.ass.${TS}@example.com`,
    ragione_sociale: `E2E ASD AREASOCI ${TS}`,
    codice_fiscale: String(TS).slice(-11),
};
const PRODOTTO = `E2E SHOP AREASOCI ${TS}`;

const ids = { pf: null, ass: null, altro: null, prodotto: null };
const BASE_API = process.env.E2E_API_URL || process.env.E2E_BASE_URL || 'https://dev.etspoint.it';

async function apiSuperuser() {
    const ctx = await pwRequest.newContext({ baseURL: BASE_API });
    const res = await ctx.post('/auth/api/login', {
        data: { email: process.env.E2E_SUPERUSER_EMAIL, password: process.env.E2E_SUPERUSER_PASSWORD },
    });
    expect(res.ok(), 'login superuser').toBeTruthy();
    const { accessToken } = await res.json();
    await ctx.dispose();
    return pwRequest.newContext({ baseURL: BASE_API, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } });
}

async function tokenSocio(email) {
    const ctx = await pwRequest.newContext({ baseURL: BASE_API });
    const res = await ctx.post('/auth/api/login', { data: { email, password: PASSWORD } });
    expect(res.ok(), `login ${email}`).toBeTruthy();
    const { accessToken } = await res.json();
    await ctx.dispose();
    return accessToken;
}

async function apiSocio(email) {
    const token = await tokenSocio(email);
    return pwRequest.newContext({ baseURL: BASE_API, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
}

// Login del socio, atteso fino all'arrivo nell'Area Soci (sessione salvata)
async function entra(page, email) {
    await login(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/area-soci$/);
}

const app = (page, key) => page.getByTestId(`app-${key}`);
const TUTTE = ['abbonamenti', 'corsi', 'negozio', 'ricevute', 'comunicazioni', 'profilo', 'aiuto'];

test.describe.serial('Area Soci', () => {
    test.beforeAll(async () => {
        const su = await apiSuperuser();
        const crea = async (body) => {
            const r = await su.post('/users/api/soci', { data: { societa_id: SOCIETA_ID, ...body } });
            expect(r.status(), await r.text()).toBe(201);
            return (await r.json()).id;
        };
        ids.pf = await crea({
            tipo_socio: 'persona_fisica', nome: PF.nome, cognome: PF.cognome, sesso: 'M',
            data_nascita: '1990-05-17', luogo_nascita: 'ROMA', codice_fiscale: PF.codice_fiscale, email: PF.email,
        });
        ids.ass = await crea({
            tipo_socio: 'associazione', ragione_sociale: ASS.ragione_sociale,
            codice_fiscale: ASS.codice_fiscale, email: ASS.email,
        });
        // Un socio qualsiasi della società, diverso da quelli di prova (per i controlli di isolamento)
        ids.altro = Number(psql('users', `select id from socios where societa_id = ${SOCIETA_ID} and id not in (${ids.pf}, ${ids.ass}) order by id limit 1`));

        const p = await su.post('/products/api', {
            data: { societaId: SOCIETA_ID, type: 'generic', description: PRODOTTO, basePrice: 12.5, visible: true, sellableOnline: true },
        });
        expect(p.status(), await p.text()).toBe(201);
        ids.prodotto = (await p.json()).id;

        for (const [socioId, email, nome, cognome] of [
            [ids.pf, PF.email, PF.nome, PF.cognome],
            [ids.ass, ASS.email, ASS.ragione_sociale, ''],
        ]) {
            const r = await su.post('/auth/api/socio-access', {
                data: { email, sharedPassword: PASSWORD, targets: [{ socio_ref_id: socioId, societaId: SOCIETA_ID, nome, cognome }] },
            });
            expect(r.ok(), await r.text()).toBeTruthy();
        }
        await su.dispose();
    });

    test.afterAll(() => {
        const soci = [ids.pf, ids.ass].filter(Boolean);
        const emails = [PF.email, ASS.email].map(e => `$$${e}$$`).join(',');
        psql('auth', `delete from "Users" where email in (${emails})`);
        if (soci.length) {
            const lista = soci.join(',');
            const pagamenti = `select id from payments where socio_id in (${lista})`;
            psql('payments', `delete from ricevuta_tokens where payment_id in (${pagamenti})`);
            psql('payments', `delete from payment_modifiche where payment_id in (${pagamenti})`);
            psql('payments', `delete from payments where socio_id in (${lista})`);
            for (const t of ['automazioni_invii', 'comunicazioni', 'iscrizioni', 'socio_contatti', 'socio_storico']) {
                psql('users', `delete from ${t} where socio_id in (${lista})`);
            }
            psql('users', `delete from socios where id in (${lista})`);
        }
        if (ids.prodotto) psql('products', `delete from "Products" where id = ${ids.prodotto}`);
    });

    test('persona fisica: la home mostra tutte le app, compreso Negozio e Corsi', async ({ page }) => {
        await entra(page, PF.email);
        await expect(page.getByRole('heading', { name: `Ciao, ${PF.nome}!` })).toBeVisible();
        for (const k of TUTTE) await expect(app(page, k)).toBeVisible();
        await expect(app(page, 'negozio')).toContainText(/\d+ prodott/);
        await expect(app(page, 'ricevute')).toContainText('Nessuna ricevuta');
        await page.screenshot({ path: 'test-results/area-soci-home.png', fullPage: true });
    });

    test('ogni app apre la sua sezione con un indirizzo proprio e il ritorno alla home', async ({ page }) => {
        await entra(page, PF.email);
        for (const k of TUTTE) {
            await app(page, k).click();
            await expect(page).toHaveURL(new RegExp(`/area-soci/${k}$`));
            await expect(page.getByTestId(`sezione-${k}`)).toBeVisible();
            await expect(page.locator('.sd-loading')).toHaveCount(0);
            await page.goBack();
            await expect(page).toHaveURL(/\/area-soci$/);
        }
        // Link diretto e indirizzo inesistente
        await page.goto('/area-soci/profilo');
        await expect(page.getByTestId('sezione-profilo')).toContainText(PF.codice_fiscale);
        await page.getByRole('link', { name: 'Torna alla home' }).click();
        await expect(page).toHaveURL(/\/area-soci$/);
        await page.goto('/area-soci/inesistente');
        await expect(page).toHaveURL(/\/area-soci$/);
    });

    test('Corsi: orario settimanale dei corsi della società', async ({ page }) => {
        await entra(page, PF.email);
        await app(page, 'corsi').click();
        const sezione = page.getByTestId('sezione-corsi');
        await expect(sezione.getByText('Non sei iscritto a nessun corso')).toBeVisible();
        await expect(sezione.locator('.sd-orario-riga').first()).toBeVisible();
        await page.screenshot({ path: 'test-results/area-soci-corsi.png', fullPage: true });
    });

    test('Aiuto: domande per i soci, non le FAQ del gestionale', async ({ page }) => {
        await entra(page, PF.email);
        await page.goto('/area-soci/aiuto');
        const sezione = page.getByTestId('sezione-aiuto');
        await expect(sezione.getByText('Ho fatto il bonifico: cosa devo fare?')).toBeVisible();
        await expect(sezione.getByText(/Prima Nota|Scadenzario/)).toHaveCount(0);
        await sezione.getByText('Ho fatto il bonifico: cosa devo fare?').click();
        await expect(sezione.getByText(/Carica quietanza/)).toBeVisible();
    });

    test('Negozio: acquisto con bonifico, poi la ricevuta da completare compare in home e in «Le mie ricevute»', async ({ page }) => {
        await entra(page, PF.email);
        await app(page, 'negozio').click();
        const card = page.locator('.sd-prodotto-card', { hasText: PRODOTTO });
        await expect(card).toContainText('€ 12,50');
        await card.getByRole('button', { name: 'Aggiungi' }).click();
        await card.getByLabel('Aumenta quantità').click();
        await page.screenshot({ path: 'test-results/area-soci-negozio.png', fullPage: true });
        await page.getByRole('button', { name: /Conferma ricevuta · € 25,00/ }).click();
        await expect(page.getByRole('heading', { name: 'Ricevuta registrata' })).toBeVisible();
        await expect(page.getByText('Istruzioni di pagamento')).toBeVisible();

        await page.getByRole('link', { name: 'Torna alla home' }).click();
        await expect(app(page, 'ricevute')).toContainText('1 da completare');
        await expect(app(page, 'ricevute').locator('.sd-app-badge')).toHaveText('1');

        await app(page, 'ricevute').click();
        const ricevuta = page.locator('.sd-ricevuta-card').first();
        await expect(ricevuta).toContainText('DA COMPLETARE');
        await expect(ricevuta).toContainText(PRODOTTO);
        await ricevuta.getByRole('button', { name: /Carica quietanza/ }).click();
        await expect(page.locator('.sd-modal')).toBeVisible();
        await page.locator('.sd-modal-close').click();

        const ordine = psql('payments', `select tipo_documento || '|' || origine || '|' || importo from payments where socio_id = ${ids.pf}`);
        expect(ordine).toBe('proforma|cliente|25.00');
    });

    test('senza prodotti online né corsi configurati le due app non compaiono', async ({ page }) => {
        await page.route('**/payments/api/socio/catalogo', r => r.fulfill({ json: [] }));
        await page.route(/\/activities\/api\/corsi\?societaId=/, r => r.fulfill({ json: [] }));
        await entra(page, PF.email);
        await expect(app(page, 'abbonamenti')).toBeVisible();
        await expect(app(page, 'negozio')).toHaveCount(0);
        await expect(app(page, 'corsi')).toHaveCount(0);
        await page.goto('/area-soci/negozio');
        await expect(page).toHaveURL(/\/area-soci$/);
    });

    test('socio associazione: vede il Negozio (ci sono prodotti online) ma non i Corsi', async ({ page }) => {
        await entra(page, ASS.email);
        await expect(app(page, 'profilo')).toBeVisible();
        await expect(app(page, 'negozio')).toBeVisible();
        await expect(app(page, 'corsi')).toHaveCount(0);
        await page.goto('/area-soci/corsi');
        await expect(page).toHaveURL(/\/area-soci$/);
        await page.goto('/area-soci/negozio');
        await expect(page.getByTestId('sezione-negozio')).toContainText(PRODOTTO);
        await page.goto('/area-soci/profilo');
        await expect(page.getByTestId('sezione-profilo')).toContainText(ASS.ragione_sociale);
    });

    test('socio associazione: senza prodotti online il Negozio sparisce', async ({ page }) => {
        await page.route(/\/payments\/api\/socio\/catalogo/, r => r.fulfill({ json: [] }));
        await entra(page, ASS.email);
        await expect(app(page, 'profilo')).toBeVisible();
        await expect(app(page, 'negozio')).toHaveCount(0);
        await page.goto('/area-soci/negozio');
        await expect(page).toHaveURL(/\/area-soci$/);
    });

    test('socio associazione: il backend mostra il catalogo e accetta l\'ordine', async () => {
        const api = await apiSocio(ASS.email);
        const catalogo = await (await api.get('/payments/api/socio/catalogo')).json();
        expect(catalogo.map(p => p.id)).toContain(ids.prodotto);
        const conto = Number(psql('payments', `select id from conti where societa_id = ${SOCIETA_ID} and modalita_pagamento = 'Bonifico' order by id limit 1`));
        const r = await api.post('/payments/api/socio/ordini', { data: { items: [{ product_id: ids.prodotto, qty: 1 }], conto_id: conto } });
        expect(r.status(), await r.text()).toBe(201);
        await api.dispose();
        const riga = psql('payments', `select tipo_documento, origine, intestatario from payments where socio_id = ${ids.ass} order by id desc limit 1`);
        expect(riga).toContain(ASS.ragione_sociale);
    });

    test('isolamento: un socio vede solo i propri dati', async () => {
        const api = await apiSocio(PF.email);

        const mio = await api.get(`/users/api/soci/${ids.pf}`);
        expect(mio.status()).toBe(200);
        const datiMiei = await mio.json();
        expect(datiMiei.frontend_password_plain).toBeUndefined();
        expect(datiMiei.societa?.smtp_password).toBeUndefined();

        expect((await api.get(`/users/api/soci/${ids.altro}`)).status()).toBe(403);
        expect((await api.get(`/users/api/soci/${ids.altro}/comunicazioni`)).status()).toBe(403);
        expect((await api.put(`/users/api/soci/${ids.altro}`, { data: { note: 'x' } })).status()).toBe(403);
        expect((await api.delete(`/users/api/soci/${ids.altro}`)).status()).toBe(403);
        expect((await api.get(`/users/api/soci?societa_id=${SOCIETA_ID}`)).status()).toBe(403);
        expect((await api.get('/users/api/societa/2')).status()).toBe(403);
        const societa = await api.get(`/users/api/societa/${SOCIETA_ID}`);
        expect(societa.status()).toBe(200);
        expect((await societa.json()).smtp_password).toBeUndefined();

        // Pagamenti: solo i propri
        expect((await api.get(`/payments/api?socio_id=${ids.pf}&societa_id=${SOCIETA_ID}`)).status()).toBe(200);
        expect((await api.get(`/payments/api?socio_id=${ids.altro}&societa_id=${SOCIETA_ID}`)).status()).toBe(403);
        expect((await api.get(`/payments/api/conti?societa_id=${SOCIETA_ID}`)).status()).toBe(403);

        // Scritture del gestionale vietate
        expect((await api.post('/products/api', { data: { societaId: SOCIETA_ID, type: 'generic', description: 'X' } })).status()).toBe(403);
        expect((await api.post('/activities/api/corsi', { data: { societaId: SOCIETA_ID } })).status()).toBe(403);
        expect((await api.get(`/activities/api/corsi/socio/${ids.altro}?societaId=${SOCIETA_ID}`)).status()).toBe(403);
        await api.dispose();
    });

    test('mobile: le app sono su due colonne', async ({ browser }) => {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'it-IT' });
        const page = await ctx.newPage();
        await entra(page, PF.email);
        await expect(app(page, 'aiuto')).toBeVisible();
        const colonne = await page.locator('.sd-apps').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
        expect(colonne).toBe(2);
        await page.screenshot({ path: 'test-results/area-soci-mobile.png', fullPage: true });
        await ctx.close();
    });
});
