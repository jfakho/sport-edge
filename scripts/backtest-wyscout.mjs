import {readFileSync} from 'node:fs';
import {createFootballModel} from '../src/forecast-model.mjs';

const source = new URL('../data/wyscout-2017-18.csv', import.meta.url);
const parisDate = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit'});
const matches = readFileSync(source, 'utf8').trim().split('\n').slice(1).map(row => {
  const [league, , kickoff, home, away, homeGoals, awayGoals] = row.split(',');
  return {league, date: parisDate.format(new Date(kickoff.replace(' ', 'T') + 'Z')), home, away, score: [Number(homeGoals), Number(awayGoals)]};
});
const outcome = ([home, away]) => home > away ? 0 : home === away ? 1 : 2;
const brier = (probabilities, result) => probabilities.reduce((sum, p, i) => sum + (p - Number(i === result)) ** 2, 0);
const byLeague = new Map();
const totals = {matches: 0, model: 0, baseline: 0};
for (const match of matches) {
  const league = byLeague.get(match.league) ?? {history: [], matches: 0, model: 0, baseline: 0};
  const history = league.history.filter(previous => previous.date < match.date).slice(-80);
  if (history.length >= 30) {
    const estimated = createFootballModel(match.date).forecast({...match, score: null}, history);
    const counts = [5, 5, 5];
    for (const previous of history) counts[outcome(previous.score)]++;
    const baseline = counts.map(count => count / (history.length + 15));
    const final = outcome(match.score);
    const modelScore = brier([estimated.home, estimated.draw, estimated.away], final);
    const baselineScore = brier(baseline, final);
    for (const aggregate of [league, totals]) {
      aggregate.matches++;
      aggregate.model += modelScore;
      aggregate.baseline += baselineScore;
    }
  }
  league.history.push(match);
  byLeague.set(match.league, league);
}
const report = (league, {matches: n, model, baseline}) => ({league, matches: n, model: model / n, baseline: baseline / n});
console.table([...Array.from(byLeague, ([league, values]) => report(league, values)), report('Total', totals)]);
