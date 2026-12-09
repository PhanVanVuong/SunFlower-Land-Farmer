const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
test('sleeping hens wait until waking, with care only at its scheduled time', () => {
  const body = source.slice(source.indexOf('  function henAwakeAt('), source.indexOf('  function henFeedShortfall('));
  const controls = { '#hen-care': { checked: false }, '#hen-feed': { checked: true }, '#hen-collect': { checked: true }, '#hen-timing-status': {} };
  const schedule = new Function('ui', 'uiEl', `const henTools=new Set(['Brush']),henBlockedMeals=new Map(); ${body}; return henSchedule;`)({ querySelector: id => controls[id] }, id => controls[`#${id}`]);
  const game = { inventory: { Brush: 1 }, henHouse: { animals: { 1: { state: 'sleeping', asleepAt: 1000, awakeAt: 91000, item: 'Brush' } } } };
  assert.equal(schedule(game, 2000).ready, false);
  assert.equal(schedule(game, 2000).next, 92000);
  assert.equal(schedule(game, 92000).ready, true);
  controls['#hen-care'].checked = true;
  assert.equal(schedule(game, 2000).next, 32000);
  assert.equal(schedule(game, 32000).ready, true);
});
test('power cooldown follows rank and previous use timestamp', () => {
  const body = source.slice(source.indexOf('  function powerReadyAt('), source.indexOf('  function tickPower('));
  const readyAt = new Function(`${body}; return powerReadyAt;`)();
  const game = { bumpkin: { skills: { 'Tree Blitz': 3 }, previousPowerUseAt: { 'Tree Blitz': 1000 } } };
  assert.equal(readyAt(game, 'Tree Blitz'), 1000 + 12 * 3600000);
  game.bumpkin.equipped = { tool: "Luna's Crescent" };
  assert.equal(readyAt(game, 'Tree Blitz'), 1000 + 6 * 3600000);
});
