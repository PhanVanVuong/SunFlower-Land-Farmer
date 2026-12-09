const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const helpers = source.slice(source.indexOf('  function powerCardState('), source.indexOf('  function powerCloseButton('));
const tickBody = source.slice(source.indexOf('  function tickPower('), source.indexOf('  function hitPoint('));

test('selects named Tree Blitz card, confirms selection and clicks Use without coordinates', () => {
  class Element {}
  const el = new Element();
  const props = { isSelected: false, onClick() {} };
  const f = { key: 'Tree Blitz', memoizedProps: props, child: { stateNode: el, memoizedProps: { onClick: props.onClick } } };
  const dialog = { contains: target => target === el, textContent: 'Tree Blitz Power Skill Ready' };
  const use = {}, clicks = [];
  const game = { bumpkin: { skills: { 'Tree Blitz': true }, previousPowerUseAt: {} } };
  const deps = { HTMLElement: Element, fibers: () => [f], reactRoot: () => ({}), visible: () => true,
    clickableElement: () => null, renderPowerSkills: () => {}, ui: { querySelector: () => ({ checked: true }) }, uiEl: () => ({ checked: true }),
    powerDialog: () => dialog, powerStatus: () => {}, allTreesChopped: () => true, powerReadyAt: () => 0,
    powerButton: (_, text) => text === 'Use' ? use : null,
    powerClick: target => { clicks.push(target); if (target === el) props.isSelected = true; return true; },
    stop: reason => { throw Error(reason); }, log: () => {}, powerCloseButton: () => ({}) };
  const api = new Function(...Object.keys(deps), `
    const SUPPORTED_POWER_SKILLS=['Tree Blitz']; const enabled={wood:true};
    const powerSkillSelections={'Tree Blitz':true}; const failures=new Map();
    let saving=null,pending=null,nextPowerCheck=0;
    let power={stage:'open',started:Date.now(),beforeUses:{},skills:['Tree Blitz'],skillIndex:0};
    ${helpers} ${tickBody}
    return {tick:tickPower, card:powerCard, selected:selectedPowerSkill};
  `)(...Object.values(deps));
  assert.equal(api.card(dialog, 'Tree Blitz'), el);
  assert.equal(api.selected(dialog, 'Tree Blitz'), false);
  api.tick(game, new Map(), new Set());
  assert.equal(api.selected(dialog, 'Tree Blitz'), true);
  api.tick(game, new Map(), new Set());
  assert.deepEqual(clicks, [el, use]);
});
