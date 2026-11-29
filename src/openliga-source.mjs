const LEAGUE = 'bl1';
const MAX_AGE = 6 * 60 * 60;

export function normalizeOpenLiga(payload) {
  if (!Array.isArray(payload)) throw new TypeError('Invalid OpenLigaDB response');
  return payload.flatMap(match => {
    const kickoff = Date.parse(match.matchDateTimeUTC);
    const home = match.team1?.teamId, away = match.team2?.teamId;
    if (match.leagueShortcut !== LEAGUE || !Number.isFinite(kickoff) || !Number.isSafeInteger(home) || !Number.isSafeInteger(away) || home === away) return [];
    const final = match.matchResults?.find(result => result.resultTypeKind === 'After90Minutes');
    const score = final && [final.pointsTeam1, final.pointsTeam2];
    return [{matchId: match.matchID, kickoff: new Date(kickoff).toISOString(), home, away,
      score: match.matchIsFinished && score?.every(n => Number.isInteger(n) && n >= 0 && n <= 35) ? score : null}];
  });
}

export async function getOpenLigaSeason(request, context) {
  const now = new Date();
  const month = Number(new Intl.DateTimeFormat('en', {timeZone: 'Europe/Berlin', month: 'numeric'}).format(now));
  const year = Number(new Intl.DateTimeFormat('en', {timeZone: 'Europe/Berlin', year: 'numeric'}).format(now));
  const season = year - Number(month < 7);
  const key = new Request(new URL('/api/sources/openliga?season=' + season, request.url));
  const cache = globalThis.caches?.default;
  try {
    const cached = await cache?.match(key);
    if (cached) return cached;
    const upstream = await fetch('https://api.openligadb.de/getmatchdata/' + LEAGUE + '/' + season, {signal: AbortSignal.timeout(6000)});
    if (!upstream.ok) throw new Error('OpenLigaDB unavailable');
    const matches = normalizeOpenLiga(await upstream.json());
    if (!matches.length) throw new Error('OpenLigaDB response contains no matches');
    const response = Response.json({ok: true, source: 'OpenLigaDB', season, receivedAt: now.toISOString(), matches},
      {headers: {'cache-control': 'public, max-age=' + MAX_AGE}});
    if (context?.waitUntil && cache) context.waitUntil(cache.put(key, response.clone()));
    return response;
  } catch {
    return Response.json({ok: false, error: 'OpenLigaDB momentanément indisponible'}, {status: 503, headers: {'cache-control': 'no-store'}});
  }
}
