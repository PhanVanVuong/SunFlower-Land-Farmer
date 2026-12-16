const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  function tick()'), source.indexOf('  uiEl("start").addEventListener'));
function setup(kind = 'crop') {
  let now = 20000, saves = 0, skills = 0, clicks = 0;
  const resource = { plantedAt: 1 };
  const candidate = { kind, id: '1', key: `${kind}:1`, action: 'work', before: JSON.stringify(resource), touchCount: 1, el: {} };
  const snapshot = { candidates: new Map([[candidate.key, candidate]]), tables: { [kind]: { 1: resource } },
    game: {}, context: {}, recoveringTrees: new Set(), saveState: { playing: true }, waiting: [] };
  const deps = { initial: { ...candidate, touchCount: 0, sentAt: 0 },
    waitForDialog: () => false, scan: () => snapshot, fingerprint: JSON.stringify,
    performance: { now: () => now }, tickSave: () => { saves++; return false; },
    tickPower: () => { skills++; return false; }, click: () => { clicks++; return true; },
    isMining: k => k === 'wood', miningSpeed: () => ({ interval: 300, clicks: 3 }),
    actionInterval: () => 300, hitPoint: () => true, log: () => {},
    uiEl: () => ({ checked: false }),
    fibers: () => [], reactRoot: () => null, syncCropSeason: () => {}, syncSaltNodeStatus: () => {}, selectAvailableSeed: () => '', applyMapView: () => {},
    tryCloseDialog: () => false,
    tickSalt: () => false, tickCraftingBox: () => false, tickDelivery: () => false, tickSaltNode: () => false, tickHoney: () => false, tickComposter: () => false,
    tickAxeRestock: () => false, tickSeedBuy: () => false, tickHen: () => false, tickCooking: () => false,
    tickGiantFruit: () => false, tickSocial: () => false, tickFlowerPlant: () => false, tickPet: () => false, tickPetWake: () => false,
    stop: reason => { throw Error(reason); }, window: { setTimeout: () => 1 }, console };
  const run = new Function(...Object.keys(deps), `
    let running=true,timer=0,lastClick=0,pending=initial,itemSelection=null,lastKind=-1,_tickId=0,
      cookingTask=null,saltTask=null,craftingTask=null,deliveryTask=null,saltNodeTask=null,honeyTask=null,compostTask=null,axeRestockTask=null,
      seedBuyTask=null,henTask=null,giantFruitTask=null,socialTask=null,flowerPlantTask=null,petTask=null,petWakePending=null,
      woodRow=null,saving=null,power=null,preparedTarget=null,activeKind=null,activeKindEmptySince=null,
      idleScans=0,nextPetWakeCheck=0,lastWoodChopAt=null;
    const MIN_DELAY=1500,MAX_DELAY=4000,status={},enabled={crop:true,fruit:true,wood:true},kinds=['crop','fruit','wood'],failures=new Map(),checkAutoReload=()=>{},taskKind=k=>k==='fruitStump'?'fruit':k,COOKING_BUILDINGS={};
    ${body}
    return { tick, pending:()=>pending, status };
  `)(...Object.values(deps));
  return { ...run, snapshot, candidate, resource, counts: () => ({ saves, skills, clicks }) };
}
test('unacknowledged farm action blocks saving, skills and repeat clicks even after timeout or missing candidate', () => {
  const s = setup();
  s.tick();
  s.snapshot.candidates.clear();
  s.tick();
  assert.deepEqual(s.counts(), { saves: 0, skills: 0, clicks: 0 });
  assert.ok(s.pending());
});
test('a confirmed chop hit permits only one next hit on the same tree', () => {
  const s = setup('wood');
  s.tick();
  assert.deepEqual(s.counts(), { saves: 0, skills: 0, clicks: 1 });
  s.tick();
  assert.equal(s.counts().clicks, 1);
});
test('confirmed resource change releases the pending action before other tasks', () => {
  const s = setup();
  s.resource.plantedAt = 2;
  s.snapshot.candidates.clear();
  s.tick();
  assert.equal(s.pending(), null);
  assert.deepEqual(s.counts(), { saves: 1, skills: 1, clicks: 0 });
});
test('crop harvests all ready plots before planting empty plots', () => {
  const s = setup();
  s.resource.plantedAt = 2; // release initial pending
  s.snapshot.candidates.clear();
  s.snapshot.candidates.set('crop:empty1', { kind: 'crop', id: 'empty1', key: 'crop:empty1', action: 'trồng', phaser: true, before: '{}' });
  s.snapshot.candidates.set('crop:ready2', { kind: 'crop', id: 'ready2', key: 'crop:ready2', action: 'thu hoạch', phaser: true, before: '{"crop":1}' });
  s.tick();
  assert.equal(s.pending()?.key, 'crop:ready2');
  assert.equal(s.pending()?.action, 'thu hoạch');
});
test('fruit prioritizes harvest -> chop stump -> plant', () => {
  const s = setup('fruit');
  s.resource.plantedAt = 2;
  s.snapshot.candidates.clear();
  s.snapshot.candidates.set('fruit:empty1', { kind: 'fruit', id: 'empty1', key: 'fruit:empty1', action: 'trồng', phaser: true, before: '{}' });
  s.snapshot.candidates.set('fruitStump:dead2', { kind: 'fruitStump', id: 'dead2', key: 'fruitStump:dead2', action: 'chặt gốc trái cây', phaser: true, before: '{"dead":1}' });
  s.snapshot.candidates.set('fruit:ready3', { kind: 'fruit', id: 'ready3', key: 'fruit:ready3', action: 'thu hoạch', phaser: true, before: '{"ready":1}' });
  s.tick();
  assert.equal(s.pending()?.key, 'fruit:ready3');
  s.snapshot.candidates.delete('fruit:ready3');
  s.snapshot.tables.fruit.ready3 = { changed: true };
  s.tick();
  assert.equal(s.pending()?.key, 'fruitStump:dead2');
});
test('woodRow promotes remaining ready tree in row and releases immediately when out of Axes', () => {
  const s = setup('wood');
  // Resolve initial pending wood:1
  s.resource.plantedAt = 2;
  s.snapshot.tables.wood = {
    a: { x: 1, y: 5, wood: { choppedAt: 0 } },
    b: { x: 2, y: 5, wood: { choppedAt: 0 } },
  };
  s.snapshot.candidates.clear();
  s.snapshot.candidates.set('wood:b', { kind: 'wood', id: 'b', key: 'wood:b', action: 'khai thác', phaser: true, before: '{}' });
  // Simulate woodRow starting on missing/insufficient-axe tree 'a' followed by ready tree 'b'
  const run = new Function('snapshot', 'status', `
    let running=true,timer=0,lastClick=0,pending=null,itemSelection=null,lastKind=-1,_tickId=0,
      cookingTask=null,saltTask=null,craftingTask=null,deliveryTask=null,saltNodeTask=null,honeyTask=null,compostTask=null,axeRestockTask=null,
      seedBuyTask=null,henTask=null,giantFruitTask=null,socialTask=null,flowerPlantTask=null,petTask=null,petWakePending=null,
      woodRow={y:5,ids:['a','b']},saving=null,power=null,preparedTarget=null,activeKind='wood',activeKindEmptySince=null,
      idleScans=0,nextPetWakeCheck=0,lastWoodChopAt=null;
    const MIN_DELAY=1500,MAX_DELAY=4000,enabled={crop:true,fruit:true,wood:true},kinds=['wood','crop'],failures=new Map(),checkAutoReload=()=>{},taskKind=c=>c.kind==='fruitStump'?'fruit':c.kind,COOKING_BUILDINGS={};
    const waitForDialog=()=>false,scan=()=>snapshot,fingerprint=JSON.stringify,performance={now:()=>20000},
      tickSave=()=>false,tickPower=()=>false,click=()=>true,isMining=k=>k==='wood',miningSpeed=()=>({interval:300,clicks:1}),
      actionInterval=()=>300,hitPoint=()=>true,log=()=>{},uiEl=()=>({checked:false}),fibers=()=>[],reactRoot=()=>null,
      syncCropSeason=()=>{},syncSaltNodeStatus=()=>{},selectAvailableSeed=()=>'',applyMapView=()=>{},tryCloseDialog=()=>false,
      tickSalt=()=>false,tickCraftingBox=()=>false,tickDelivery=()=>false,tickSaltNode=()=>false,tickHoney=()=>false,tickComposter=()=>false,
      tickAxeRestock=()=>false,tickSeedBuy=()=>false,tickHen=()=>false,tickCooking=()=>false,tickGiantFruit=()=>false,tickSocial=()=>false,
      tickFlowerPlant=()=>false,tickPet=()=>false,tickPetWake=()=>false,stop=m=>{throw Error(m);},window={setTimeout:()=>1};
    ${body}
    return { tick, woodRow:()=>woodRow, activeKind:()=>activeKind, pending:()=>pending, clearPending:()=>{pending=null;preparedTarget=null;} };
  `)(s.snapshot, {});
  // First tick: 'a' is missing from candidates, promotes 'b' and chops it
  run.tick();
  assert.equal(run.pending()?.key, 'wood:b');
  // Now simulate running out of Axes while 'a' is still in woodRow
  run.clearPending();
  s.snapshot.candidates.clear();
  s.snapshot.waiting = ['Không đủ Axe để chặt cây gỗ.'];
  run.tick();
  assert.equal(run.woodRow(), null);
  assert.equal(run.activeKind(), null);
});

test('click(target) throwing Not ready places target key on 30s failures cooldown so lower-priority tasks run next', () => {
  let saltRuns = 0;
  const badPlot = { kind: 'crop', id: 'bad1', key: 'crop:bad1', action: 'thu hoạch', phaser: true, before: '{"crop":1}' };
  const failures = new Map();
  const logs = [];
  const run = new Function('badPlot', 'failures', 'logs', 'onSalt', `
    let running=true,timer=0,lastClick=0,pending=null,itemSelection=null,lastKind=-1,_tickId=0,
      cookingTask=null,saltTask=null,craftingTask=null,deliveryTask=null,saltNodeTask=null,honeyTask=null,compostTask=null,axeRestockTask=null,
      seedBuyTask=null,henTask=null,giantFruitTask=null,socialTask=null,flowerPlantTask=null,petTask=null,petWakePending=null,
      woodRow=null,saving=null,power=null,preparedTarget=null,activeKind=null,activeKindEmptySince=null,
      idleScans=0,nextPetWakeCheck=0,lastWoodChopAt=null;
    const MIN_DELAY=1500,MAX_DELAY=4000,status={},enabled={crop:true,saltNode:true},kinds=['crop','saltNode'],checkAutoReload=()=>{},taskKind=c=>c.kind==='fruitStump'?'fruit':c.kind,COOKING_BUILDINGS={};
    const waitForDialog=()=>false,fingerprint=JSON.stringify,performance={now:()=>20000},
      scan=()=>({ candidates: new Map([[badPlot.key, badPlot]]), tables: { crop: { bad1: { crop: 1 } } }, game: {}, context: {}, recoveringTrees: new Set(), saveState: { playing: true }, waiting: [] }),
      tickSave=()=>false,tickPower=()=>false,
      click=()=>{ throw new Error('Not ready'); },
      isMining=()=>false,miningSpeed=()=>({interval:300,clicks:1}),
      actionInterval=()=>300,hitPoint=()=>true,log=(m)=>logs.push(m),
      uiEl=(id)=>({ checked: id === 'auto-recover' }),
      fibers=()=>[],reactRoot=()=>null,syncCropSeason=()=>{},syncSaltNodeStatus=()=>{},selectAvailableSeed=()=>'',applyMapView=()=>{},tryCloseDialog=()=>false,
      tickSalt=()=>false,tickCraftingBox=()=>false,tickDelivery=()=>false,tickSaltNode=()=>{ onSalt(); return true; },tickHoney=()=>false,tickComposter=()=>false,
      tickAxeRestock=()=>false,tickSeedBuy=()=>false,tickHen=()=>false,tickCooking=()=>false,tickGiantFruit=()=>false,tickSocial=()=>false,
      tickFlowerPlant=()=>false,tickPet=()=>false,tickPetWake=()=>false,stop=m=>{throw Error(m);},window={setTimeout:()=>1},console={error:()=>{}};
    ${body}
    return { tick };
  `)(badPlot, failures, logs, () => { saltRuns++; });

  // Tick 1: click(crop:bad1) throws Not ready -> deferred 30s in failures
  const before = Date.now();
  run.tick();
  assert.ok(failures.has('crop:bad1'), 'failed plot key must be recorded in failures');
  assert.ok(failures.get('crop:bad1') >= before + 29000, 'cooldown must be ~30s');
  assert.ok(logs.some(m => m.includes('crop:bad1') && m.includes('30s')));

  // Tick 2: crop:bad1 is skipped -> saltNode runs immediately (never starved)
  run.tick();
  assert.equal(saltRuns, 1, 'saltNode must run once bad crop plot is on cooldown');
});
