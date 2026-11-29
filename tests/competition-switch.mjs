import assert from 'node:assert/strict';
import {stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const origin = 'http://cotego.test';
const assets = new URL('../public/', import.meta.url);
const fixture = (id, team1, team2) => ({
  date: '2026-11-29', time: '21:00', team1, team2, score: null,
  _sourceId: id, _status: 'SCHEDULED', _kickoffUtc: '2026-11-29T20:00:00Z',
});
const champions = fixture(100, 'Paris Saint-Germain', 'AS Roma');
const ligue1 = fixture(200, 'Rennes', 'Lille');
const browser = await chromium.launch({executablePath: process.env.COTEGO_CHROMIUM_PATH});
try {
  for (const width of [375, 390]) {
    const page = await browser.newPage({viewport: {width, height: 844}, isMobile: true, hasTouch: true, serviceWorkers: 'block'});
    await page.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'));
    const franceRequest = Promise.withResolvers();
    const englandRequest = Promise.withResolvers();
    let franceRequests = 0;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const send = (json, status = 200) => route.fulfill({status, json});
      switch (url.pathname) {
        case '/api/football-featured':
          return send({ok: true, competitions: [{ok: true, league: 'intl.cl', matches: [champions], historicalMatches: []}]});
        case '/api/football/fr.1':
          if (++franceRequests === 1) return send({error: 'Source indisponible'}, await franceRequest.promise);
          if (franceRequests === 2) return send({ok: true, league: 'intl.cl', matches: [champions]});
          return send({ok: true, league: 'fr.1', matches: [ligue1]});
        case '/api/football/en.1':
          await englandRequest.promise;
          return send({ok: true, league: 'en.1', matches: [fixture(300, 'Arsenal', 'Chelsea')]});
        case '/api/status':
          return send({ok: true, oddsConfigured: false});
      }
      if (url.pathname.startsWith('/api/')) return send({}, 404);
      const path = fileURLToPath(new URL(url.pathname === '/' ? './index.html' : '.' + url.pathname, assets));
      if (!(await stat(path).catch(() => null))?.isFile()) return route.fulfill({status: 404});
      return route.fulfill({path});
    });

    await page.goto(origin);
    const teams = page.locator('.featured-team-name');
    const tab = league => page.locator(`[data-featured-league="${league}"]`);
    await teams.first().waitFor();
    assert.deepEqual(await teams.allTextContents(), ['Paris Saint-Germain', 'AS Roma']);

    await tab('fr.1').click();
    assert.equal(await tab('fr.1').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await teams.allTextContents(), [], 'Ligue 1 must not relabel the previous Champions League fixture');
    assert.equal(await page.locator('.sidebar [data-competition].selected').getAttribute('data-competition'), 'fr.1');
    await page.getByText('Chargement de la sélection…', {exact: true}).waitFor();
    franceRequest.resolve(503);
    const retry = page.locator('#featured-grid').getByRole('button', {name: 'Réessayer'});
    await retry.waitFor();
    assert.deepEqual(await teams.allTextContents(), []);
    await retry.click();
    await page.getByText(/Réponse sportive non valide/).first().waitFor();
    assert.deepEqual(await teams.allTextContents(), [], 'A mismatched API response must not produce any cards');
    await retry.click();
    await teams.first().waitFor();
    assert.deepEqual(await teams.allTextContents(), ['Rennes', 'Lille']);

    await tab('en.1').click();
    assert.deepEqual(await teams.allTextContents(), []);
    await tab('intl.cl').click();
    const lateResponse = page.waitForResponse('**/api/football/en.1');
    englandRequest.resolve();
    await (await lateResponse).finished();
    assert.equal(await tab('intl.cl').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await teams.allTextContents(), ['Paris Saint-Germain', 'AS Roma']);
    await page.close();
    console.log(`PASS Competition changes, unavailable feed, retry and late response at ${width}px`);
  }
} finally {
  await browser.close();
}
