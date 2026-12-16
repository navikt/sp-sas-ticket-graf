import { expect, test } from '@playwright/test';

test('forsiden lister epicene med framdrift', async ({ page }) => {
    await page.goto('/');

    const cards = page.getByTestId('aktive-epicer').getByTestId('epic-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.filter({ hasText: 'Avklare rettighetskategori' })).toContainText('12/14');
});

test('forsiden viser utestående avklaringer gruppert etter type', async ({ page }) => {
    await page.goto('/');

    const grupper = page.getByTestId('avklaringer').getByTestId('avklaringsgruppe');
    await expect(grupper).toHaveCount(4);
    await expect(grupper.nth(0)).toHaveAttribute('data-type', 'fag');
    await expect(grupper.nth(3)).toHaveAttribute('data-type', 'ikke-migrert');

    const fag = page.locator('[data-testid="avklaring"][data-number="951"]');
    await expect(fag).toContainText('Skal backfill omfatte perioder før 2020?');
    await expect(fag.getByRole('link', { name: 'Eksempel' })).toHaveAttribute('href', '/eksempel');
    await expect(fag.getByTestId('blokkerer')).toHaveText('Blokkerer #905, #906');
});

test('forsiden skjuler ferdige epicer til du åpner dem', async ({ page }) => {
    await page.goto('/');

    const ferdige = page.getByTestId('ferdige-epicer');
    const card = ferdige.getByTestId('epic-card');
    await expect(card).toHaveCount(1);
    await expect(card).toBeHidden();

    await ferdige.getByText('Ferdige epicer (1)').click();
    await expect(card).toBeVisible();
    await expect(card).toContainText('Ferdig eksempel');
    await expect(card).toContainText('2/2');
});

test('forsiden skjuler epicer som ikke er oppdatert de siste 7 dagene', async ({ page }) => {
    await page.goto('/');

    const inaktive = page.getByTestId('inaktive-epicer');
    const card = inaktive.getByTestId('epic-card');
    await expect(card).toHaveCount(1);
    await expect(card).toBeHidden();

    await inaktive.getByText('Inaktive epicer (1)').click();
    await expect(card).toBeVisible();
    await expect(card).toContainText('Graderte andre ytelser');
});

test('tidslinjen viser leveringsdatoen for ferdige epicer', async ({ page }) => {
    await page.goto('/tidslinje');

    const epic = page.getByTestId('tidslinje-epic').filter({ hasText: 'Ferdig eksempel' });
    await expect(epic.getByTestId('levert')).toHaveText('15. okt. 2026');
    await expect(epic.getByRole('link', { name: 'Ferdig eksempel' })).toHaveAttribute('href', '/ferdig-eksempel');
});

test('viser grafen for en epic med status, fase og lenke til issuet', async ({ page }) => {
    await page.goto('/eksempel');

    await expect(page.getByRole('heading', { name: 'Eksempel på en epic med alle statuser' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Spec #900' })).toHaveAttribute(
        'href',
        'https://github.com/navikt/sp-sas-issues/issues/900',
    );
    await expect(page.getByTestId('progress-label')).toHaveText('2 av 7 ferdig');
    await expect(page.getByTestId('count-blokkert')).toContainText('2');
    await expect(page.getByTestId('count-mangler-avklaring')).toContainText('1');

    const graph = page.getByRole('region', { name: 'Avhengighetsgraf' });
    await expect(graph.getByTestId('ticket')).toHaveCount(9);
    await expect(graph.getByTestId('fase')).toHaveCount(3);
    await expect(graph.locator('[data-testid="fase"][data-fase="1"]')).toContainText('Grunnmur');
    const steps = page.getByTestId('phase-step');
    await expect(steps.nth(0).getByTestId('phase-title')).toHaveText('Grunnmur');
    await expect(steps.nth(2).getByTestId('phase-title')).toHaveText('Fase 3');
    await expect(steps.nth(1).getByRole('button', { name: 'Om fasen' })).toHaveCount(0);
    const om = steps.nth(0).getByRole('button', { name: 'Om fasen' });
    await expect(page.getByRole('tooltip', { name: 'Oppdiktet fase for mock.' })).toBeHidden();
    await om.hover();
    await expect(page.getByRole('tooltip')).toHaveText('Oppdiktet fase for mock.');
    await expect(page.getByRole('tooltip')).toBeVisible();

    const ferdig = graph.locator('[data-testid="ticket"][data-number="901"]');
    await expect(ferdig).toHaveAttribute('data-status', 'ferdig');
    await expect(ferdig.getByTestId('closed-at')).toHaveText('✓ 2. okt. 2026');
    await expect(ferdig.getByRole('link', { name: 'Skjelett for sp-eksempel' })).toHaveAttribute(
        'href',
        'https://github.com/navikt/sp-sas-issues/issues/901',
    );

    const popup = page.waitForEvent('popup');
    await ferdig.getByRole('link', { name: 'Skjelett for sp-eksempel' }).click();
    await (await popup).close();

    const statuses = await graph
        .locator('[data-testid="ticket"][data-external="false"]')
        .evaluateAll((nodes) => nodes.map((it) => `${it.dataset.number}:${it.dataset.status}`).sort());
    expect(statuses).toEqual([
        '901:ferdig',
        '902:ferdig',
        '903:pågår',
        '904:klar',
        '905:blokkert',
        '906:blokkert',
        '907:mangler-avklaring',
    ]);

    await expect(graph.locator('.react-flow__edge')).toHaveCount(9);
});

test('viser blokkeringer fra andre epicer og lenker til grafen deres', async ({ page }) => {
    await page.goto('/eksempel');

    const external = page.locator('[data-testid="ticket"][data-external="true"]');
    await expect(external).toHaveCount(2);

    await external.getByRole('link', { name: '↗ avklare-rettighetskategori' }).click();
    await expect(page).toHaveURL(/\/avklare-rettighetskategori$/);
    await expect(page.getByRole('heading', { name: 'Avklare rettighetskategori' })).toBeVisible();
});

test('viser fasene, markerer ferdige faser og ticketen som avslutter fasen', async ({ page }) => {
    await page.goto('/avklare-rettighetskategori');

    const steps = page.getByTestId('phase-step');
    await expect(steps).toHaveCount(5);
    await expect(steps.first()).toHaveAttribute('data-status', 'ferdig');
    await expect(steps.first()).toContainText('Ferdig 4. nov. 2026');

    const graph = page.getByRole('region', { name: 'Avhengighetsgraf' });
    await expect(graph.locator('[data-testid="fase"][data-fase="1"]')).toHaveAttribute('data-status', 'ferdig');
    await expect(graph.locator('[data-testid="fase"][data-fase="4"]')).toHaveAttribute('data-status', 'ikke startet');
    await expect(graph.locator('[data-testid="ticket"][data-number="22"]')).toHaveAttribute('data-closes-phase', '1');
});

test('utleder faser fra utrullingene når issuene ikke har fase', async ({ page }) => {
    await page.goto('/graderte-andre-ytelser');

    await expect(page.getByText('Utledet fra utrullingene')).toBeVisible();
    const graph = page.getByRole('region', { name: 'Avhengighetsgraf' });
    await expect(graph.getByTestId('fase')).toHaveCount(2);
    await expect(graph.locator('[data-testid="ticket"][data-number="38"]')).toHaveAttribute('data-closes-phase', '1');
    await expect(graph.locator('[data-testid="ticket"][data-number="48"]')).toHaveAttribute('data-closes-phase', '2');
});

test('bytter epic med velgeren', async ({ page }) => {
    await page.goto('/avklare-rettighetskategori');

    await page.getByLabel('Velg epic').selectOption('graderte-andre-ytelser');

    await expect(page).toHaveURL(/\/graderte-andre-ytelser$/);
    await expect(page.getByTestId('progress-label')).toHaveText('8 av 17 ferdig');
});

test('viser en egen side for en ukjent epic', async ({ page }) => {
    await page.goto('/finnes-ikke');

    await expect(page.getByRole('heading', { name: 'Fant ikke epicen' })).toBeVisible();
});

test('knappen nede til høyre henter dataene på nytt', async ({ page }) => {
    await page.goto('/eksempel');
    await expect(page).toHaveTitle('Sas Epics');

    const refresh = page.getByRole('button', { name: 'Hent på nytt' });
    await refresh.click();
    await expect(refresh).toBeEnabled();
    await expect(page.getByTestId('progress-label')).toHaveText('2 av 7 ferdig');
});

test('viser grafen i fullskjerm og går tilbake', async ({ page }) => {
    await page.goto('/eksempel');

    const graph = page.getByRole('region', { name: 'Avhengighetsgraf' });
    const knapp = graph.getByTestId('fullskjerm');
    await expect(knapp).toHaveAccessibleName('Vis i fullskjerm');

    await knapp.click();
    await expect(knapp).toHaveAccessibleName('Avslutt fullskjerm');
    await expect(knapp).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => document.fullscreenElement?.contains(document.querySelector('.react-flow')))).toBe(
        true,
    );

    await knapp.click();
    await expect(knapp).toHaveAccessibleName('Vis i fullskjerm');
    expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
});

test('forsiden lister wayfinder-kartene', async ({ page }) => {
    await page.goto('/');

    const card = page.getByTestId('aapne-kart').getByTestId('kart-card');
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('Eksempel på et wayfinder-kart');
    await expect(card.getByRole('link').first()).toHaveAttribute('href', '/kart/960');
});

test('viser et wayfinder-kart med destinasjon, frontier og graf', async ({ page }) => {
    await page.goto('/kart/960');

    await expect(page.getByRole('heading', { name: 'Eksempel på et wayfinder-kart' })).toBeVisible();
    await expect(page.getByTestId('destinasjon')).toContainText('En spec i');
    await expect(page.getByTestId('progress-label')).toHaveText('1 av 6 løst');

    const frontier = page.getByTestId('frontieren').getByTestId('kart-ticket');
    await expect(frontier).toHaveCount(2);
    await expect(frontier.nth(0)).toHaveAttribute('data-number', '963');
    await expect(frontier.nth(0).getByTestId('neste')).toBeVisible();
    await expect(frontier.nth(1).getByTestId('neste')).toHaveCount(0);

    const tatt = page.getByTestId('tatt').getByTestId('kart-ticket');
    await expect(tatt).toHaveCount(1);
    await expect(tatt).toHaveAttribute('data-number', '962');

    const graph = page.getByRole('region', { name: 'Avhengighetsgraf' });
    await expect(graph.getByTestId('ticket')).toHaveCount(7);
    await expect(graph.locator('[data-testid="ticket"][data-next="true"]')).toHaveAttribute('data-number', '963');
    await expect(graph.locator('[data-testid="ticket"][data-number="964"]').getByTestId('wayfinder-type')).toHaveText(
        'Prototype · HITL',
    );

    await expect(page.getByTestId('beslutninger')).toContainText('Undersøke hvordan eksempel-appen deployes');
    await expect(page.getByTestId('ikke-spesifisert')).toContainText('Arbeidsflyt for designere');
    await expect(page.getByTestId('kart-rad')).toHaveCount(6);
});

test('viser en feilside for kart som ikke finnes', async ({ page }) => {
    await page.goto('/kart/999');

    await expect(page.getByText('Fant ikke kartet')).toBeVisible();
});
