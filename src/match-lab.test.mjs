import test from 'node:test';
import assert from 'node:assert/strict';
import lab from '../public/cotego-match-lab.js';
import {createFootballModel} from './forecast-model.mjs';

const grid = [
  {i: 0, j: 0, p: 0.25},
  {i: 1, j: 0, p: 0.25},
  {i: 2, j: 1, p: 0.5},
];
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} ≠ ${expected}`);

test('complementary goal thresholds cannot occur together', () => {
  const result = lab.compare(grid, 'over25', 'under25');
  assert.equal(result.both, 0);
  assert.equal(result.neither, 0);
  closeTo(result.onlyA, 0.5);
  closeTo(result.onlyB, 0.5);
});

test('nested goal thresholds use the same probability mass', () => {
  const result = lab.compare(grid, 'over25', 'over15');
  assert.equal(result.onlyA, 0);
  closeTo(result.both, 0.5);
  closeTo(result.neither, 0.5);
});

test('a goalless match has equal halves and the three half outcomes partition the distribution', () => {
  assert.deepEqual(lab.compare([{i: 0, j: 0, p: 1}], 'first', 'tied'), {both: 0, onlyA: 0, onlyB: 1, neither: 0});
  const result = lab.compare([{i: 1, j: 0, p: 1}], 'first', 'second');
  assert.equal(result.both, 0);
  assert.equal(result.neither, 0);
  closeTo(result.onlyA, 0.45);
  closeTo(result.onlyB, 0.55);
});

test('new forecasts retain three individually calculated markets with a common possible score', () => {
  const model = createFootballModel('2026-11-29');
  const match = {date:'2026-11-30', home:'Domicile', away:'Extérieur'};
  for (const score of [[0, 0], [1, 0], [0, 5], [5, 0], [7, 7]]) {
    const history = Array.from({length: 20}, () => ({...match, date:'2026-11-18', score}));
    const projected = model.forecast(match, history);
    const rules = projected.tiers.map(tier => {
      assert.ok(tier.market);
      const rule = model.MARKET_TYPES.find(([code]) => code === tier.market.code)[3];
      closeTo(tier.market.p, projected.grid.filter(({i, j}) => rule(i, j)).reduce((sum, x) => sum + x.p, 0));
      return rule;
    });
    assert.ok(projected.grid.some(({i, j}) => rules.every(rule => rule(i, j))));
  }
});
