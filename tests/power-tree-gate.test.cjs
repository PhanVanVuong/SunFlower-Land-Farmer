const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  function tickPower('), source.indexOf('  function hitPoint('));
function run({ treesReady = false, chopped = true, skills = ['Tree Blitz'] } = {}) {
  const checked = [], clicks = [];
  const deps = {
    SUPPORTED_POWER_SKILLS: skills, renderPowerSkills() {}, powerSkillSelections: {},
    enabled: { wood: true }, saving: null, pending: null,
    allTreesChopped: () => chopped, powerReadyAt: (_, name) => { checked.push(name); return 0; },
    ui: { querySelector: () => ({ checked: true }) }, uiEl: () => ({ checked: true }), powerStatus() {},
    powerOpener: () => ({ icon: {}, opener: 'open' }), powerAlertVisible: () => true,
    suspendDialogClosing() {}, powerClick: el => { clicks.push(el); return true; },
  };
  const tick = new Function(...Object.keys(deps), `let power=null,nextPowerCheck=0; ${body}; return tickPower;`)(...Object.values(deps));
  tick({ bumpkin: { skills: Object.fromEntries(skills.map(name => [name, 1])) } },
    new Map(treesReady ? [['wood:1', { kind: 'wood' }]] : []), new Map());
  return { checked, clicks };
}
test('ready trees prevent Tree Blitz cooldown checks and opening the skill panel', () => {
  assert.deepEqual(run({ treesReady: true }), { checked: [], clicks: [] });
});
test('unconfirmed tree recovery prevents opening the skill panel', () => {
  assert.deepEqual(run({ chopped: false }), { checked: [], clicks: [] });
});
test('Tree Blitz is checked after all trees are chopped', () => {
  assert.deepEqual(run(), { checked: ['Tree Blitz'], clicks: ['open'] });
});
test('ready trees do not block Instant Growth', () => {
  assert.deepEqual(run({ treesReady: true, skills: ['Instant Growth', 'Tree Blitz'] }),
    { checked: ['Instant Growth'], clicks: ['open'] });
});
