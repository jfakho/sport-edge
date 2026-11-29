(function (root, factory) {
  const evidence = factory();
  if (typeof module === 'object' && module.exports) module.exports = evidence;
  else root.CotegoMatchEvidence = evidence;
})(globalThis, function () {
  // Crosswalk for teams present in the 2026–27 Bundesliga feeds.
  const openLigaIds = {1:65, 2:175, 3:6, 4:7, 5:40, 6:9, 7:100, 10:16, 12:134, 15:81, 16:95, 17:112, 18:87, 19:91, 28:80, 29:31, 719:198, 721:1635};
  const round = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 1, minimumFractionDigits: 1});
  let archivePromise, openLigaPromise, openLigaAt;

  function recentForm(match, history) {
    const [home, away] = match.teamIds ?? [];
    if (!home || !away) return null;
    const cutoff = Date.parse(match.kickoffUtc);
    if (!Number.isFinite(cutoff)) return null;
    const prior = history.filter(row => row.score && row.teamIds && Date.parse(row.kickoffUtc) < cutoff)
      .sort((a, b) => Date.parse(b.kickoffUtc) - Date.parse(a.kickoffUtc));
    const form = id => prior.filter(row => row.teamIds.includes(id)).slice(0, 5).map(row => {
      const side = row.teamIds.indexOf(id);
      const goals = row.score[side], against = row.score[1-side];
      return {result: goals > against ? 'V' : goals === against ? 'N' : 'D', score: [goals, against], opponent: side === 0 ? row.away : row.home};
    });
    return {home: form(home), away: form(away), headToHead: prior.filter(row => row.teamIds.includes(home) && row.teamIds.includes(away)).length};
  }

  function checkOpenLiga(match, rows) {
    const [home, away] = (match.teamIds ?? []).map(id => openLigaIds[id]);
    const candidates = rows.filter(row => row.home === home && row.away === away);
    if (candidates.length !== 1) return 'Rencontre sans correspondance unique.';
    const [second] = candidates;
    const kickoff = Date.parse(match.kickoffUtc), secondaryKickoff = Date.parse(second.kickoff);
    if (!Number.isFinite(kickoff) || !Number.isFinite(secondaryKickoff)) return 'Horaire non vérifiable sur les deux sources.';
    if (kickoff !== secondaryKickoff) return 'Écart entre les horaires des deux sources.';
    if (!match.score || !second.score) return 'Horaire concordant. Score final à confirmer.';
    return match.score.every((goal, index) => goal === second.score[index])
      ? 'Horaire et score concordants sur les deux sources.' : 'Écart entre les scores des deux sources.';
  }

  function getJSON(path) {
    return fetch(path, {signal: AbortSignal.timeout(8000)}).then(response => {
      if (!response.ok) throw Error('Source unavailable');
      return response.json();
    });
  }

  function readArchive() {
    archivePromise ??= getJSON('/data/wyscout-2017-18.json').catch(error => {
      archivePromise = undefined;
      throw error;
    });
    return archivePromise;
  }

  function mount(panel, match, history) {
    const form = recentForm(match, history);
    if (form) {
      for (const [key, games] of [['home', form.home], ['away', form.away]]) {
        const list = panel.querySelector('[data-form-' + key + ']');
        if (!games.length) {
          const empty = document.createElement('li');
          empty.textContent = 'Aucun résultat dans la source chargée.';
          list.append(empty);
        }
        for (const game of games) {
          const item = document.createElement('li');
          const badge = document.createElement('b');
          badge.dataset.formResult = game.result;
          badge.textContent = game.result;
          item.append(badge, ' ' + game.score.join('–') + ' contre ' + game.opponent);
          list.append(item);
        }
      }
      panel.querySelector('[data-head-to-head]').textContent = form.headToHead + ' confrontation' + (form.headToHead > 1 ? 's' : '') + ' dans l’historique chargé.';
    }
    const benchmark = panel.querySelector('[data-archive-benchmark]');
    if (['fr.1', 'en.1', 'es.1', 'it.1', 'de.1'].includes(match.league)) {
      readArchive().then(data => {
        const league = data.leagues[match.league];
        benchmark.textContent = round.format(league.corners / league.matches) + ' corners et '
          + round.format(league.fouls / league.matches) + ' événements de faute par match sur ' + league.matches + ' rencontres.';
      }).catch(() => { benchmark.textContent = 'Archive momentanément indisponible.'; });
    }
    if (match.league === 'de.1') {
      const checked = panel.querySelector('[data-openliga-check]');
      if (!openLigaPromise || Date.now() - openLigaAt > 6 * 60 * 60 * 1000) {
        openLigaAt = Date.now();
        openLigaPromise = getJSON('/api/sources/openliga').catch(error => {
          openLigaPromise = undefined;
          throw error;
        });
      }
      openLigaPromise.then(data => {
        const kickoff = new Date(match.kickoffUtc);
        const season = kickoff.getUTCFullYear() - Number(kickoff.getUTCMonth() < 6);
        checked.textContent = season === data.season ? checkOpenLiga(match, data.matches) : 'Saison du match hors du flux de contrôle actuel.';
      }).catch(() => { checked.textContent = 'Seconde source momentanément indisponible.'; });
    }
  }

  return {recentForm, checkOpenLiga, mount};
});
