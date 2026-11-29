(function (root, factory) {
  const lab = factory();
  if (typeof module === 'object' && module.exports) module.exports = lab;
  else root.CotegoMatchLab = lab;
})(globalThis, function () {
  const firstHalfShare = 0.45;
  const groups = {
    'Résultat à 90 minutes': {
      home: (h, a) => h > a,
      draw: (h, a) => h === a,
      away: (h, a) => h < a,
    },
    'Buts': {
      over15: (h, a) => h + a >= 2,
      over25: (h, a) => h + a >= 3,
      under25: (h, a) => h + a <= 2,
      over35: (h, a) => h + a >= 4,
      btts: (h, a) => h > 0 && a > 0,
      notBtts: (h, a) => h === 0 || a === 0,
    },
    'Mi-temps avec le plus de buts': {
      first: (h, a, first) => 2 * first > h + a,
      tied: (h, a, first) => 2 * first === h + a,
      second: (h, a, first) => 2 * first < h + a,
    },
  };
  const events = Object.assign({}, ...Object.values(groups));

  function halfDistribution(total) {
    const weights = [(1 - firstHalfShare) ** total];
    for (let first = 1; first <= total; first++) {
      weights.push(weights[first - 1] * (total - first + 1) / first * firstHalfShare / (1 - firstHalfShare));
    }
    return weights;
  }

  function compare(grid, a, b) {
    const eventA = events[a], eventB = events[b];
    const result = {both: 0, onlyA: 0, onlyB: 0, neither: 0};
    const weightsByTotal = new Map();
    for (const {i, j, p} of grid) {
      const total = i + j;
      if (!weightsByTotal.has(total)) weightsByTotal.set(total, halfDistribution(total));
      weightsByTotal.get(total).forEach((weight, first) => {
        const isA = eventA(i, j, first), isB = eventB(i, j, first);
        result[isA ? (isB ? 'both' : 'onlyA') : (isB ? 'onlyB' : 'neither')] += p * weight;
      });
    }
    return result;
  }

  function mount(panel, grid, match) {
    const labels = {
      home: 'Victoire de ' + match.home, draw: 'Match nul', away: 'Victoire de ' + match.away,
      over15: 'Au moins 2 buts', over25: 'Au moins 3 buts', under25: 'Au plus 2 buts', over35: 'Au moins 4 buts',
      btts: 'Les deux équipes marquent', notBtts: 'Au moins une équipe ne marque pas',
      first: 'Plus de buts en première mi-temps', tied: 'Autant de buts dans les deux mi-temps',
      second: 'Plus de buts en seconde mi-temps',
    };
    const [a, b] = panel.querySelectorAll('select');
    for (const select of [a, b]) {
      for (const [label, group] of Object.entries(groups)) {
        const optgroup = document.createElement('optgroup');
        optgroup.label = label;
        optgroup.append(...Object.keys(group).map(key => new Option(labels[key], key)));
        select.append(optgroup);
      }
    }
    a.value = 'home';
    b.value = 'over25';
    const frenchPercent = new Intl.NumberFormat('fr-FR', {style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1});
    const percent = p => p > 0 && p < 0.0005 ? '< 0,1 %' : frenchPercent.format(p);
    function update() {
      const result = compare(grid, a.value, b.value);
      panel.querySelector('[data-lab-a]').textContent = percent(result.both + result.onlyA);
      panel.querySelector('[data-lab-b]').textContent = percent(result.both + result.onlyB);
      panel.querySelector('[data-lab-both]').textContent = percent(result.both);
      panel.querySelector('[data-lab-relation]').textContent = result.both === 0 ? 'Ces deux événements s’excluent.'
        : result.onlyA === 0 && result.onlyB === 0 ? 'Ces deux critères décrivent le même événement.'
        : result.onlyA === 0 ? 'Le premier événement implique le second.'
        : result.onlyB === 0 ? 'Le second événement implique le premier.'
        : 'Ces deux événements peuvent se produire ensemble.';
      for (const segment of panel.querySelectorAll('[data-lab-segment]')) {
        segment.style.flexGrow = result[segment.dataset.labSegment];
      }
    }
    a.addEventListener('change', update);
    b.addEventListener('change', update);
    update();
  }

  return {compare, mount};
});
