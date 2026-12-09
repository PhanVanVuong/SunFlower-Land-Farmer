const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
test('scan reuses supplied nodes, but standalone calls always traverse fresh state', () => {
  const body = source.slice(source.indexOf('  function scan('), source.indexOf('  function powerDialog('));
  let traversals = 0, received;
  const fresh = [], provided = [{ memoizedProps: {} }];
  const game = { inventory: {}, crops: {}, trees: {}, stones: {}, fruitPatches: {} };
  const controls = { selected: { value: '' }, fertilizer: { value: 'none' }, priorities: [] };
  const deps = { reactRoot: () => ({}), fibers: () => { traversals++; return fresh; },
    gameContext: nodes => { received = nodes; return { gameService: { getSnapshot: () => ({ context: { state: game, actions: [] }, matches: () => true }) } }; },
    syncCropSeason() {}, syncSaltNodeStatus() {}, selectAvailableSeed() {}, ui: { querySelector: () => ({ checked: false }) },
    uiEl: () => ({ checked: false }),
    seedControls: { crop: controls, fruit: controls }, autoNextSeedControl: { checked: false }, enabled: {} };
  const scan = new Function(...Object.keys(deps), `${body}; return scan;`)(...Object.values(deps));
  assert.equal(scan(provided).game, game); assert.equal(received, provided); assert.equal(traversals, 0);
  scan(); assert.equal(received, fresh); assert.equal(traversals, 1);
  scan(); assert.equal(traversals, 2);
});
test('shared chicken/composter click preserves single-click and blocked-state behavior', () => {
  const body = source.slice(source.indexOf('  function compostClick('), source.indexOf('  function tickComposter('));
  const events = []; let blocked = false, hit = true;
  const deps = { errorDialogSnapshot: () => ({ blocked }), hitPoint: () => hit ? { x: 7, y: 8, hit: { dispatchEvent: e => events.push(e) } } : null,
    MouseEvent: function(type, options) { this.type = type; Object.assign(this, options); }, window: {} };
  const api = new Function(...Object.keys(deps), `let running=true; ${body}; return {click:compostClick,stop:()=>running=false};`)(...Object.values(deps));
  assert.equal(api.click({}), true); assert.equal(events.length, 1); assert.equal(events[0].type, 'click');
  assert.equal(events[0].clientX, 7); assert.equal(events[0].clientY, 8);
  blocked = true; assert.equal(api.click({}), false);
  blocked = false; hit = false; assert.equal(api.click({}), false);
  hit = true; api.stop(); assert.equal(api.click({}), false); assert.equal(events.length, 1);
});
