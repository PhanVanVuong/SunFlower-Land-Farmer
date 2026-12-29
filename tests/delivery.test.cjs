const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const deliverySlice = source.slice(
  source.indexOf("  let deliveryTask = null,"),
  source.indexOf("  let craftingTask = null,")
);

function setup(overrides = {}) {
  const sent = [];
  const logs = [];
  const stops = [];
  let saving = null;
  let saveSettingsCount = 0;
  let renderNpcControlsCount = 0;
  const controls = {
    "delivery-tickets": { checked: true },
    "delivery-coins": { checked: true },
    "delivery-sfl": { checked: false },
    "delivery-profit-only": { checked: false },
    "delivery-auto-cook": { checked: false },
    "delivery-auto-skip": { checked: false },
    "delivery-coins-per-flower": { value: "1000" },
    "delivery-max-ticket-cost": { value: "0.5" },
    "delivery-allow-sfl-cost": { checked: false },
    "delivery-max-coins": { value: "0" },
    "delivery-blacklist": { value: "" },
    "delivery-status": { textContent: "" },
    "delivery-orders-list": null,
    ...(overrides.controls || {}),
  };
  const disabledNpcs = new Set(overrides.disabledNpcs || []);
  const game = {
    bumpkin: { experience: 500000 },
    island: { type: "volcano", ascensionLevel: 0 },
    vip: { expiresAt: Date.now() + 86400000 },
    coins: 5000,
    balance: 10,
    ban: { status: "ok" },
    inventory: { Sunflower: 200, Potato: 100, Egg: 50, Honey: 20, "Pumpkin Soup": 5 },
    delivery: { orders: [] },
    ...(overrides.game || {}),
  };
  const ctx = {
    farmId: 123,
    visitorId: undefined,
    actions: [{ type: "order.delivered" }],
    state: game,
    ...(overrides.ctx || {}),
  };
  const snapshot = {
    context: ctx,
    matches: s => s === "playing",
    ...(overrides.snapshot || {}),
  };
  const service = {
    getSnapshot: () => snapshot,
    send: evt => sent.push(evt),
  };
  const deps = {
    uiEl: id => controls[id] || null,
    deliveryDisabledNpcs: disabledNpcs,
    enabled: { delivery: true, ...(overrides.enabled || {}) },
    errorDialogSnapshot: () => ({ blocked: false }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({ gameService: service }),
    gameBridge: () => null,
    danger: () => null,
    log: (msg, level) => logs.push({ msg, level }),
    stop: reason => stops.push(reason),
    saveSettings: () => { saveSettingsCount++; },
    renderDeliveryNpcControls: () => { renderNpcControlsCount++; },
    running: overrides.running !== undefined ? overrides.running : true,
    location: { href: "https://sunflower-land.com/play/" },
    COOKING_BUILDINGS: { firepit: "Fire Pit", kitchen: "Kitchen", bakery: "Bakery", deli: "Deli", smoothie: "Smoothie Shack" },
  };
  const api = new Function(...Object.keys(deps), `
    let activeKind=null, pending=null, preparedTarget=null, itemSelection=null,
      saving=null, power=null, woodRow=null, cookingTask=null, flowerPlantTask=null,
      petTask=null, socialTask=null, saltTask=null, craftingTask=null, giantFruitTask=null,
      axeRestockTask=null, seedBuyTask=null, henTask=null, compostTask=null, honeyTask=null,
      saltNodeTask=null, _snapTick=0;
    ${deliverySlice}
    return {
      tickDelivery,
      deliveryBlockedReason,
      deliveryOrderCategory,
      deliveryOrderEconomics,
      deliveryEffectiveReward,
      deliveryRecipeCost,
      deliveryBestCoinRate,
      deliverySyncCoinsPerFlower,
      deliverySkipReason,
      deliverySortOrders,
      deliveryFindCookCandidate,
      deliveryConfig,
      deliveryHasCropkeeper,
      deliveryNpcAvatarUrls,
      deliveryChapterTicketInfo,
      deliveryHasOrderItems,
      deliveryManualDeliverBlockReason,
      deliveryManualAction,
      deliveryToggleNpc,
      renderDeliveryOrders,
      setSelectedId: id => { deliverySelectedOrderId = id; },
      getSelectedId: () => deliverySelectedOrderId,
      setPrices: p2p => { deliveryPrices.p2p = p2p; deliveryPrices.fetchedAt = Date.now(); },
      task: () => deliveryTask,
      saved: () => saving,
      clearSave: () => { saving = null; },
      resetCooldown: () => { nextDeliveryCheck = 0; },
    };
  `)(...Object.values(deps));
  return {
    api, game, ctx, controls, disabledNpcs, sent, logs, stops,
    saveSettingsCount: () => saveSettingsCount,
    renderNpcControlsCount: () => renderNpcControlsCount,
  };
}

test("filters orders by reward category (ticket, coins, sfl) and per-NPC toggles", () => {
  const s = setup({ disabledNpcs: ["tywin"] });
  const now = Date.now();
  const cfg = s.api.deliveryConfig();
  assert.equal(s.api.deliveryOrderCategory({ from: "bert", reward: { coins: 0 } }), "ticket");
  assert.equal(s.api.deliveryOrderCategory({ from: "betty", reward: { coins: 500 } }), "coins");
  assert.equal(s.api.deliveryOrderCategory({ from: "grimbly", reward: { sfl: 0.5 } }), "sfl");

  assert.equal(s.api.deliveryBlockedReason({ id: "1", from: "bert", readyAt: now - 1000, items: { Sunflower: 10 }, reward: {} }, s.game, cfg, now), null);
  assert.equal(s.api.deliveryBlockedReason({ id: "2", from: "tywin", readyAt: now - 1000, items: { Sunflower: 10 }, reward: {} }, s.game, cfg, now), "Đã tắt NPC này");
  assert.equal(s.api.deliveryBlockedReason({ id: "3", from: "grimbly", readyAt: now - 1000, items: { Sunflower: 10 }, reward: { sfl: 0.5 } }, s.game, cfg, now), "Tắt nhóm FLOWER");
});

test("enforces cost guardrails: blocks sfl cost by default, maxCoins cap, and case-insensitive blacklist", () => {
  const s = setup({
    controls: {
      "delivery-max-coins": { value: "100" },
      "delivery-blacklist": { value: "egg, Pumpkin Soup" },
    },
  });
  const now = Date.now();
  const cfg = s.api.deliveryConfig();
  assert.match(s.api.deliveryBlockedReason({ id: "1", from: "bert", readyAt: now - 1, items: { sfl: 1 }, reward: {} }, s.game, cfg, now), /FLOWER/);
  assert.match(s.api.deliveryBlockedReason({ id: "2", from: "bert", readyAt: now - 1, items: { coins: 250 }, reward: {} }, s.game, cfg, now), /Coins/);
  assert.equal(s.api.deliveryBlockedReason({ id: "3", from: "bert", readyAt: now - 1, items: { coins: 100 }, reward: {} }, s.game, cfg, now), null);
  assert.match(s.api.deliveryBlockedReason({ id: "4", from: "betty", readyAt: now - 1, items: { Egg: 5 }, reward: { coins: 200 } }, s.game, cfg, now), /Vật phẩm cấm/);
  assert.match(s.api.deliveryBlockedReason({ id: "5", from: "betty", readyAt: now - 1, items: { "Pumpkin Soup": 1 }, reward: { coins: 200 } }, s.game, cfg, now), /Vật phẩm cấm/);
});

test("delivers eligible orders sequentially with friendship:true, confirms completedAt, and saves once at the end", () => {
  const now = Date.now();
  const orders = [
    { id: "o1", from: "bert", readyAt: now - 5000, items: { Sunflower: 10 }, reward: {} },
    { id: "o2", from: "betty", readyAt: now - 5000, items: { Potato: 10 }, reward: { coins: 200 } },
    { id: "o3", from: "raven", readyAt: now + 60000, items: { Sunflower: 5 }, reward: {} },
  ];
  const s = setup({ game: { delivery: { orders } } });

  // First tick sends o2 (Coins before Ticket per Flower -> Coin -> Ticket priority)
  assert.equal(s.api.tickDelivery(s.game), true);
  assert.deepEqual(s.sent, [{ type: "order.delivered", id: "o2", friendship: true }]);
  assert.equal(s.api.saved(), null);

  // Unconfirmed tick waits without resending
  assert.equal(s.api.tickDelivery(), true);
  assert.equal(s.sent.length, 1);

  // Confirm o2 -> immediately chains to o1 (Ticket)
  orders[1].completedAt = now;
  assert.equal(s.api.tickDelivery(), true);
  assert.deepEqual(s.sent[1], { type: "order.delivered", id: "o1", friendship: true });
  assert.equal(s.api.saved(), null);

  // Confirm o1 -> o3 is not ready yet -> finishes and schedules save once
  orders[0].completedAt = now;
  assert.equal(s.api.tickDelivery(), true);
  assert.equal(s.api.task(), null);
  assert.ok(s.api.saved());
  assert.equal(s.sent.length, 2);
});

test("respects visiting state, soft-ban on FLOWER orders, and Cropkeeper reputation for Goblins", () => {
  const now = Date.now();
  const s = setup({
    controls: { "delivery-sfl": { checked: true } },
    game: {
      bumpkin: { experience: 0 },
      island: { type: "basic", ascensionLevel: 0 },
      vip: null,
      ban: { status: "investigating" },
      delivery: {
        orders: [
          { id: "g1", from: "grimtooth", readyAt: now - 1, items: { Sunflower: 5 }, reward: { sfl: 1 } },
        ],
      },
    },
  });
  const cfg = s.api.deliveryConfig();
  assert.equal(s.api.deliveryBlockedReason(s.game.delivery.orders[0], s.game, cfg, now), "Đơn FLOWER tạm khóa");
  s.game.ban.status = "ok";
  assert.equal(s.api.deliveryBlockedReason(s.game.delivery.orders[0], s.game, cfg, now), "Chưa đủ uy tín Cropkeeper");
  s.ctx.visitorId = 999;
  assert.equal(s.api.tickDelivery(s.game), false);
  assert.equal(s.sent.length, 0);
});

test("profitOnly: enforces P2P -10% Cost < Reward, allows cooked/unpriced items on Ticket orders by FLOWER/Ticket", () => {
  const now = Date.now();
  const s = setup({
    controls: {
      "delivery-profit-only": { checked: true },
      "delivery-sfl": { checked: true },
      "delivery-coins-per-flower": { value: "320" },
      "delivery-max-ticket-cost": { value: "0.5" },
    },
    game: {
      inventory: { Sunflower: 200, Potato: 100, Egg: 50, Honey: 20, "Pumpkin Soup": 5, "Red Daffodil": 2 },
    },
  });
  // Without prices loaded yet -> blocks safely
  assert.equal(
    s.api.deliveryBlockedReason({ id: "p0", from: "betty", readyAt: now - 1, items: { Sunflower: 10 }, reward: { coins: 500 } }, s.game, s.api.deliveryConfig(), now),
    "Chưa có bảng giá P2P"
  );

  // Set P2P prices: Sunflower = 0.01 (0.009 after -10%), Egg = 0.2 (0.18 after -10%), Pumpkin = 0.05 (0.045 after -10%)
  s.api.setPrices({ Sunflower: 0.01, Egg: 0.2, Pumpkin: 0.05 });
  const cfg = s.api.deliveryConfig();

  // FLOWER order: 100 Sunflower => Cost = 0.90 < Reward 1.0 => OK; 120 Sunflower => Cost = 1.08 >= 1.0 => Blocked
  assert.equal(s.api.deliveryBlockedReason({ id: "f1", from: "grimbly", readyAt: now - 1, items: { Sunflower: 100 }, reward: { sfl: 1.0 } }, s.game, cfg, now), null);
  assert.match(s.api.deliveryBlockedReason({ id: "f2", from: "grimbly", readyAt: now - 1, items: { Sunflower: 120 }, reward: { sfl: 1.0 } }, s.game, cfg, now), /Lỗ/);

  // Coins order with Pumpkin Soup (10*0.045 = 0.45) + 10 Sunflower (0.09) = 0.54 < 500/320 (1.5625) => ALLOWED
  assert.equal(s.api.deliveryBlockedReason({ id: "c1", from: "betty", readyAt: now - 1, items: { "Pumpkin Soup": 1, Sunflower: 10 }, reward: { coins: 500 } }, s.game, cfg, now), null);

  // Ticket order (bert = 2 base + 2 VIP = 4 tickets):
  // - With cooked dish ("Pumpkin Soup": 0.45 / 4 = 0.1125 <= 0.50) + unpriced flower ("Red Daffodil": 0) => ALLOWED!
  assert.equal(s.api.deliveryBlockedReason({ id: "t1", from: "bert", readyAt: now - 1, items: { "Pumpkin Soup": 1, "Red Daffodil": 1 }, reward: {} }, s.game, cfg, now), null);
  // - Pure P2P items: 10 Egg => Cost = 1.80 / 4 VIP tickets = 0.45 <= 0.50 => ALLOWED with VIP
  assert.equal(s.api.deliveryBlockedReason({ id: "t2", from: "bert", readyAt: now - 1, items: { Egg: 10 }, reward: {} }, s.game, cfg, now), null);
  // - Without VIP: bert = 2 tickets => 1.80 / 2 = 0.90 > 0.50 => BLOCKED
  s.game.vip = null;
  assert.match(s.api.deliveryBlockedReason({ id: "t3", from: "bert", readyAt: now - 1, items: { Egg: 10 }, reward: {} }, s.game, cfg, now), /Đắt/);

  // P2P Coin Converter rate: picks highest Betty sellPrice / p2pPrice rounded to integer
  assert.deepEqual(
    s.api.deliveryBestCoinRate({ Duskberry: 0.889, Celestine: 0.17796667, Banana: 0.02302, Wood: 0.00001 }),
    { rate: 1125, item: "Duskberry" }
  );
  assert.deepEqual(
    s.api.deliveryBestCoinRate({ Celestine: 0.17796667, Sunflower: 0, Potato: -1 }),
    { rate: 1124, item: "Celestine" }
  );
  assert.deepEqual(s.api.deliveryBestCoinRate({ Wood: 0.014 }), { rate: 0, item: "" });
  assert.deepEqual(s.api.deliveryBestCoinRate(null), { rate: 0, item: "" });

  // Auto-sync vs manual override for #delivery-coins-per-flower
  s.controls["delivery-coins-per-flower"].value = "320";
  assert.equal(s.api.deliverySyncCoinsPerFlower(1125, 0, false), true);
  assert.equal(s.controls["delivery-coins-per-flower"].value, "1125");
  // Auto-updates across 15m refreshes when value matches previous auto rate
  assert.equal(s.api.deliverySyncCoinsPerFlower(1140, 1125, false), true);
  assert.equal(s.controls["delivery-coins-per-flower"].value, "1140");
  // Preserves manual custom value when force = false
  s.controls["delivery-coins-per-flower"].value = "950";
  assert.equal(s.api.deliverySyncCoinsPerFlower(1140, 1125, false), false);
  assert.equal(s.controls["delivery-coins-per-flower"].value, "950");
  // Overwrites manual custom value when force = true (user clicks refresh)
  assert.equal(s.api.deliverySyncCoinsPerFlower(1140, 1125, true), true);
  assert.equal(s.controls["delivery-coins-per-flower"].value, "1140");
});

test("boosted rewards: applies VIP, Double Delivery, bumpkin skills, Chef Apron, and Faction Crown", () => {
  const now = Date.UTC(2026, 11, 10, 12, 0, 0);
  const s = setup({
    game: {
      vip: { expiresAt: now + 86400000 },
      faction: { name: "goblins" },
      calendar: { dates: [{ name: "doubleDelivery", date: "2026-12-10" }] },
      bumpkin: {
        experience: 500000,
        skills: { "Betty's Friend": 2, "Nom Nom": 1 }, // +45% + 10%
        equipped: { coat: "Chef Apron", hat: "Goblin Crown" }, // +20% + 25%
      },
      npcs: {},
    },
  });
  // Betty cake order: base 1000 coins * (1 + 0.45 + 0.10 + 0.20 + 0.25) * 2 (Double Delivery) = 4000 coins = 4.0 FLOWER
  const rew = s.api.deliveryEffectiveReward(
    { id: "b1", from: "betty", items: { "Sunflower Cake": 1 }, reward: { coins: 1000 } },
    s.game, now, 1000
  );
  assert.equal(rew.boosted, true);
  assert.ok(Math.abs(rew.rewardFlower - 4.0) < 1e-6);

  // Bert ticket order: (2 base + 2 VIP) * 2 Double Delivery = 8 tickets
  const tRew = s.api.deliveryEffectiveReward(
    { id: "b2", from: "bert", items: { Sunflower: 10 }, reward: {} },
    s.game, now, 1000
  );
  assert.equal(tRew.tickets, 8);
});

test("recipe cost: blocks owned dish costing > 1 FLOWER, allows <= 1 FLOWER, and queues profitable missing dishes for auto-cook/age", () => {
  const now = Date.now();
  const s = setup({
    controls: {
      "delivery-profit-only": { checked: true },
      "delivery-auto-cook": { checked: true },
      "delivery-sfl": { checked: true },
      "delivery-coins-per-flower": { value: "1000" },
    },
    game: {
      inventory: {
        Pumpkin: 50,
        Potato: 50,
        Egg: 100,
        Salt: 20,
        Anchovy: 5,
        "Pumpkin Soup": 1,
        "Boiled Eggs": 1,
      },
      agingShed: { level: 1, racks: { aging: [], spice: [] } },
      buildings: { "Fire Pit": [{ coordinates: { x: 0, y: 0 }, readyAt: 0, crafting: [] }] },
    },
  });
  // Pumpkin = 0.05 (10 Pumpkin => Pumpkin Soup recipeCost = 0.45 <= 1.0)
  // Egg = 0.20 (10 Egg => Boiled Eggs recipeCost = 1.80 > 1.0)
  // Potato = 0.02 (8 Potato => Mashed Potato recipeCost = 0.144)
  // Salt = 0.10, Anchovy = 0.10 (Aged Anchovy recipeCost = 0.18)
  s.api.setPrices({ Pumpkin: 0.05, Egg: 0.2, Potato: 0.02, Salt: 0.1, Anchovy: 0.1 });
  const cfg = s.api.deliveryConfig();

  // Owned Pumpkin Soup (0.45 <= 1.0) vs Reward 1.0 FLOWER => ALLOWED
  assert.equal(
    s.api.deliveryBlockedReason({ id: "rc1", from: "grimbly", readyAt: now - 1, items: { "Pumpkin Soup": 1 }, reward: { sfl: 1.0 } }, s.game, cfg, now),
    null
  );
  // Owned Boiled Eggs (1.80 > 1.0) even with Reward 5.0 FLOWER => BLOCKED (> 1 FLOWER)
  assert.match(
    s.api.deliveryBlockedReason({ id: "rc2", from: "grimbly", readyAt: now - 1, items: { "Boiled Eggs": 1 }, reward: { sfl: 5.0 } }, s.game, cfg, now),
    /Món kho đắt/
  );
  // Missing Mashed Potato (cost 0.144 < reward 0.5) => auto-cook candidate (firepit)
  const orders = [
    { id: "ac1", from: "betty", readyAt: now - 1, items: { "Mashed Potato": 1 }, reward: { coins: 100 } }, // loss (0.144 >= 0.10)
    { id: "ac2", from: "betty", readyAt: now - 1, items: { "Mashed Potato": 1 }, reward: { coins: 500 } }, // profit (0.144 < 0.50)
    { id: "ac3", from: "grimbly", readyAt: now - 1, items: { "Aged Anchovy": 1 }, reward: { sfl: 1.0 } }, // FLOWER priority + aging
  ];
  const cand1 = s.api.deliveryFindCookCandidate(orders, s.game, cfg, now);
  assert.equal(cand1.item, "Aged Anchovy");
  assert.equal(cand1.kind, "aging");
  assert.equal(cand1.recipe, "Anchovy");

  // Once Anchovy is already queued in agingShed, moves to Mashed Potato (ac2, skips losing ac1)
  s.game.agingShed.racks.aging.push({ id: "j1", fish: "Anchovy", readyAt: now + 60000 });
  const cand2 = s.api.deliveryFindCookCandidate(orders, s.game, cfg, now);
  assert.equal(cand2.item, "Mashed Potato");
  assert.equal(cand2.kind, "firepit");

  // Auto-cook also queues missing dish for Ticket orders within FLOWER/Ticket cap
  const ticketCand = s.api.deliveryFindCookCandidate([
    { id: "ac_t1", from: "bert", readyAt: now - 1, items: { "Mashed Potato": 1 }, reward: {} }, // 0.144 / 4 = 0.036 <= 0.5
  ], s.game, cfg, now);
  assert.equal(ticketCand.item, "Mashed Potato");
  assert.equal(ticketCand.kind, "firepit");
  assert.equal(ticketCand.collectOnly, false);

  // Ready dish already finished in a disabled kitchen -> returns collectOnly:true so tickDelivery collects it!
  s.game.buildings["Fire Pit"][0].crafting.push({ name: "Mashed Potato", readyAt: now - 1000 });
  const collectCand = s.api.deliveryFindCookCandidate([
    { id: "ac_t2", from: "bert", readyAt: now - 1, items: { "Mashed Potato": 1 }, reward: {} },
  ], s.game, cfg, now);
  assert.equal(collectCand.item, "Mashed Potato");
  assert.equal(collectCand.kind, "firepit");
  assert.equal(collectCand.collectOnly, true);

  // Ready aged fish in Aging Shed -> also returns collectOnly:true!
  s.game.agingShed.racks.aging[0].readyAt = now - 1000;
  const collectAge = s.api.deliveryFindCookCandidate([
    { id: "ac_a1", from: "grimbly", readyAt: now - 1, items: { "Aged Anchovy": 1 }, reward: { sfl: 1.0 } },
  ], s.game, cfg, now);
  assert.equal(collectAge.item, "Aged Anchovy");
  assert.equal(collectAge.kind, "aging");
  assert.equal(collectAge.collectOnly, true);
});

test("priority order: sorts Flower -> Coin -> Ticket, highest profit first within Flower/Coin, cheapest per ticket within Ticket", () => {
  const now = Date.now();
  const s = setup({
    controls: {
      "delivery-profit-only": { checked: true },
      "delivery-sfl": { checked: true },
      "delivery-coins-per-flower": { value: "1000" },
    },
    game: { vip: null },
  });
  s.api.setPrices({ Sunflower: 0.01 });
  const cfg = s.api.deliveryConfig();
  const orders = [
    { id: "t_exp", from: "bert", readyAt: now - 1, items: { Sunflower: 100 }, reward: {} }, // ticket 0.45/t
    { id: "c_low", from: "betty", readyAt: now - 1, items: { Sunflower: 10 }, reward: { coins: 200 } }, // coin +0.11
    { id: "f_low", from: "grimbly", readyAt: now - 1, items: { Sunflower: 10 }, reward: { sfl: 0.5 } }, // flower +0.41
    { id: "t_cheap", from: "raven", readyAt: now - 1, items: { Sunflower: 100 }, reward: {} }, // ticket 0.225/t
    { id: "c_high", from: "peggy", readyAt: now - 1, items: { Sunflower: 10 }, reward: { coins: 800 } }, // coin +0.71
    { id: "f_high", from: "gordo", readyAt: now - 1, items: { Sunflower: 10 }, reward: { sfl: 2.0 } }, // flower +1.91
  ];
  const ids = s.api.deliverySortOrders(orders, s.game, cfg, now).map(x => x.order.id);
  assert.deepEqual(ids, ["f_high", "f_low", "c_high", "c_low", "t_cheap", "t_exp"]);
});

test("auto-skip: skips eligible orders >= 24h for loss/guardrails/disabled NPC, never skips missing stock or ticket non-P2P", () => {
  const now = Date.now();
  const old = now - 86400000 - 1000;
  const recent = now - 3600000;
  const s = setup({
    disabledNpcs: ["tywin"],
    controls: {
      "delivery-profit-only": { checked: true },
      "delivery-auto-skip": { checked: true },
      "delivery-blacklist": { value: "Honey" },
      "delivery-coins-per-flower": { value: "1000" },
      "delivery-max-ticket-cost": { value: "0.5" },
    },
    game: {
      vip: null,
      inventory: { Sunflower: 5, Egg: 50, Honey: 10, "Pumpkin Soup": 2 },
    },
  });
  s.api.setPrices({ Sunflower: 0.01, Egg: 0.2, Honey: 0.1 });
  const cfg = s.api.deliveryConfig();

  // < 24h -> never skip
  assert.equal(s.api.deliverySkipReason({ id: "s0", from: "betty", createdAt: recent, readyAt: recent, items: { Egg: 10 }, reward: { coins: 100 } }, s.game, cfg, now), null);
  // >= 24h and Loss -> skip
  assert.equal(s.api.deliverySkipReason({ id: "s1", from: "betty", createdAt: old, readyAt: old, items: { Egg: 10 }, reward: { coins: 100 } }, s.game, cfg, now), "Đơn lỗ");
  // >= 24h and Disabled NPC -> skip
  assert.equal(s.api.deliverySkipReason({ id: "s2", from: "tywin", createdAt: old, readyAt: old, items: { Sunflower: 1 }, reward: {} }, s.game, cfg, now), "NPC đã tắt");
  // >= 24h and Blacklist -> skip
  assert.match(s.api.deliverySkipReason({ id: "s3", from: "betty", createdAt: old, readyAt: old, items: { Honey: 1 }, reward: { coins: 5000 } }, s.game, cfg, now), /Vật phẩm cấm/);
  // >= 24h and Profitable but missing stock -> DO NOT SKIP
  assert.equal(s.api.deliverySkipReason({ id: "s4", from: "betty", createdAt: old, readyAt: old, items: { Sunflower: 50 }, reward: { coins: 1000 } }, s.game, cfg, now), null);
  // >= 24h and Ticket with cooked dish exceeding maxTicketCost (1.80 / 2 = 0.90 > 0.5) -> SKIP
  assert.equal(s.api.deliverySkipReason({ id: "s5", from: "bert", createdAt: old, readyAt: old, items: { "Boiled Eggs": 1 }, reward: {} }, s.game, cfg, now), "Vé quá đắt");
  // >= 24h and Ticket with cheap dish (0 / 2 = 0 <= 0.5) -> DO NOT SKIP
  assert.equal(s.api.deliverySkipReason({ id: "s6", from: "bert", createdAt: old, readyAt: old, items: { "Pumpkin Soup": 1 }, reward: {} }, s.game, cfg, now), null);

  // Full tickDelivery dispatch & confirmation of order.skipped
  s.game.delivery.orders = [
    { id: "sk1", from: "betty", createdAt: old, readyAt: old, items: { Egg: 10 }, reward: { coins: 100 } },
  ];
  assert.equal(s.api.tickDelivery(s.game), true);
  assert.deepEqual(s.sent, [{ type: "order.skipped", id: "sk1" }]);
  // Confirm removal of old order id (replaced by new order id)
  s.game.delivery.orders = [
    { id: "sk1_new", from: "betty", createdAt: now, readyAt: now, items: { Sunflower: 50 }, reward: { coins: 1000 } },
  ];
  assert.equal(s.api.tickDelivery(), true);
  assert.equal(s.api.task(), null);
  assert.ok(s.api.saved());
});

test("assets audit: cookingIcon, SALT_FISH_ICONS, fermentationIcon, and flower pickers resolve verified SFL URLs", () => {
  const iconSlice = source.slice(
    source.indexOf("  const SALT_FISH_NAMES ="),
    source.indexOf("  const FLOWER_COMMON_SEEDS =")
  );
  const icons = new Function(`${iconSlice}; return { SALT_FISH_NAMES, SALT_FISH_ICONS, FERMENTATION_STATIC_RECIPES, fermentationIcon, COOKING_FOODS, PET_ALL_FOODS, cookingIcon };`)();
  const allFoods = [...new Set([...Object.values(icons.COOKING_FOODS).flat(), ...icons.PET_ALL_FOODS])];
  for (const f of allFoods) assert.ok(icons.cookingIcon(f).startsWith("https://"), `missing cookingIcon for ${f}`);
  assert.match(icons.cookingIcon("Saltbite"), /food\/salt_snack\.png$/);
  assert.match(icons.cookingIcon("Cornbread"), /food\/corn_bread\.png$/);
  assert.match(icons.cookingIcon("Kale & Mushroom Pie"), /food\/mushroom_kale_pie\.png$/);
  assert.match(icons.cookingIcon("Truffle Cake"), /food\/truffle_cake\.webp$/);
  assert.equal(icons.SALT_FISH_ICONS.Napoleanfish, "napoleonfish");
  assert.equal(icons.SALT_FISH_ICONS.Parrotfish, "parrot_fish");
  for (const r of Object.keys(icons.FERMENTATION_STATIC_RECIPES)) {
    assert.ok(icons.fermentationIcon(r).startsWith("https://"), `missing fermentationIcon for ${r}`);
  }
  assert.equal(source.includes("sfl.world/img/flowers"), false);
});

test("010-US4: DELIVERY_BETTY_SELL_PRICES includes Crystal Leaf at 50 coins", () => {
  const priceSlice = source.slice(
    source.indexOf("  const DELIVERY_BETTY_SELL_PRICES ="),
    source.indexOf("  function deliverySyncCoinsPerFlower(")
  );
  const { DELIVERY_BETTY_SELL_PRICES, deliveryBestCoinRate } = new Function(
    `${priceSlice}; return { DELIVERY_BETTY_SELL_PRICES, deliveryBestCoinRate };`
  )();
  assert.equal(DELIVERY_BETTY_SELL_PRICES["Crystal Leaf"], 50);
  assert.equal(DELIVERY_BETTY_SELL_PRICES.Saltwort, 50);
  const res = deliveryBestCoinRate({ "Crystal Leaf": 0.1 });
  assert.equal(res.item, "Crystal Leaf");
  assert.equal(res.rate, 500);
});

test("014-US1: deliveryNpcAvatarUrls resolves all 24 delivery NPCs to animated webp with silhouette fallback", () => {
  const s = setup();
  const npcs = [
    "pumpkin' pete", "bert", "finley", "raven", "miranda", "finn", "pharaoh", "cornwell", "timmy", "tywin", "jester",
    "peggy", "blacksmith", "betty", "corale", "tango", "old salty", "victoria",
    "grimbly", "grimtooth", "grubnuk", "gambit", "gordo", "guria",
  ];
  for (const npc of npcs) {
    const urls = s.api.deliveryNpcAvatarUrls(npc);
    assert.equal(urls.length, 2, `Expected primary + fallback URL for ${npc}`);
    assert.match(urls[0], /^https:\/\/animations\.sunflower-land\.com\/animated_webp\/0_v1_[0-9_]+\/idle-small$/);
    assert.match(urls[1], /\/npcs\/silhouette\.webp$/);
  }
  // Case-insensitive lookup + unknown fallback
  assert.equal(s.api.deliveryNpcAvatarUrls("Betty")[0], s.api.deliveryNpcAvatarUrls("betty")[0]);
  const unknown = s.api.deliveryNpcAvatarUrls("unknown_npc");
  assert.equal(unknown.length, 1);
  assert.match(unknown[0], /\/npcs\/silhouette\.webp$/);
});

test("014-US2: deliveryChapterTicketInfo maps Salt Awakening, Ascension Age, Cave Dwellers, and default fallback", () => {
  const s = setup();
  const salt = s.api.deliveryChapterTicketInfo(Date.parse("2026-06-01T00:00:00.000Z"));
  assert.equal(salt.name, "Salt Rock");
  assert.equal(salt.panelKey, "delivery-ticket-salt");
  assert.match(salt.icon, /salt_rock_ticket\.webp$/);

  const asc = s.api.deliveryChapterTicketInfo(Date.parse("2026-09-01T00:00:00.000Z"));
  assert.equal(asc.name, "Shiny Feather");
  assert.equal(asc.panelKey, "delivery-ticket-ascension");
  assert.match(asc.icon, /shiny_feather\.webp$/);

  const cave = s.api.deliveryChapterTicketInfo(Date.parse("2026-12-30T00:00:00.000Z"));
  assert.equal(cave.name, "Duende Cap");
  assert.equal(cave.panelKey, "delivery-ticket-duende");
  assert.match(cave.icon, /beetle_wing\.webp$/);

  const fallback = s.api.deliveryChapterTicketInfo(Date.parse("2028-01-01T00:00:00.000Z"));
  assert.equal(fallback.name, "Tickets");
  assert.equal(fallback.panelKey, "delivery-ticket");
  assert.match(fallback.icon, /icons\/ticket\.png$/);
});

test("014-US3: deliveryManualDeliverBlockReason ignores bot profit/blacklist/NPC filters but enforces game rules", () => {
  const now = Date.now();
  const s = setup({
    disabledNpcs: ["betty"],
    controls: {
      "delivery-profit-only": { checked: true },
      "delivery-blacklist": { value: "Sunflower" },
    },
  });
  s.api.setPrices({ Sunflower: 10 }); // huge loss for bot filter
  const order = { id: "m1", from: "betty", readyAt: now - 1000, items: { Sunflower: 10 }, reward: { coins: 10 } };
  const cfg = s.api.deliveryConfig();
  assert.ok(s.api.deliveryBlockedReason(order, s.game, cfg, now), "Bot filter should block losing/disabled order");
  assert.equal(s.api.deliveryHasOrderItems(order, s.game), true);
  assert.equal(s.api.deliveryManualDeliverBlockReason(order, s.game, now), null, "Manual deliver should allow when items exist");

  // Blocks when missing items, completed, not ready, soft-banned SFL, or missing Cropkeeper
  assert.match(s.api.deliveryManualDeliverBlockReason({ ...order, items: { Sunflower: 9999 } }, s.game, now), /Thiếu Sunflower/);
  assert.equal(s.api.deliveryHasOrderItems({ ...order, items: { Sunflower: 9999 } }, s.game), false);
  assert.equal(s.api.deliveryManualDeliverBlockReason({ ...order, completedAt: now }, s.game, now), "Đã giao");
  assert.equal(s.api.deliveryManualDeliverBlockReason({ ...order, readyAt: now + 5000 }, s.game, now), "Chưa đến giờ mở");
  s.game.ban = { status: "investigating" };
  assert.equal(s.api.deliveryManualDeliverBlockReason({ ...order, from: "grimbly", reward: { sfl: 1 } }, s.game, now), "Đơn FLOWER tạm khóa");
  s.game.ban = { status: "ok" };
  s.game.vip = null;
  s.game.bumpkin = { experience: 0 };
  s.game.island = { type: "basic", ascensionLevel: 0 };
  assert.equal(s.api.deliveryManualDeliverBlockReason({ ...order, from: "grimtooth", reward: { sfl: 1 } }, s.game, now), "Chưa đủ uy tín Cropkeeper");
});

test("014-US3: deliveryManualAction dispatches deliver/skip when Auto Delivery is off without auto-chaining", () => {
  const now = Date.now();
  const orders = [
    { id: "o1", from: "betty", createdAt: now - 90000000, readyAt: now - 1000, items: { Sunflower: 10 }, reward: { coins: 100 } },
    { id: "o2", from: "bert", createdAt: now - 90000000, readyAt: now - 1000, items: { Potato: 5 }, reward: {} },
    { id: "o3", from: "peggy", createdAt: now - 1000, readyAt: now - 1000, items: { Egg: 999 }, reward: { coins: 100 } },
  ];
  const s = setup({ enabled: { delivery: false }, game: { delivery: { orders } } });

  // Missing items rejected
  assert.equal(s.api.deliveryManualAction("deliver", "o3"), false);
  assert.equal(s.sent.length, 0);

  // Manual deliver succeeds even though enabled.delivery === false
  assert.equal(s.api.deliveryManualAction("deliver", "o1"), true);
  assert.deepEqual(s.sent, [{ type: "order.delivered", id: "o1", friendship: true }]);
  assert.equal(s.api.task().manual, true);

  // Busy guard prevents duplicate dispatch
  assert.equal(s.api.deliveryManualAction("deliver", "o2"), false);
  assert.equal(s.sent.length, 1);

  // Confirm o1 via tickDelivery -> clears task, schedules save, does NOT auto-chain to o2
  orders[0].completedAt = now;
  assert.equal(s.api.tickDelivery(), true);
  assert.equal(s.api.task(), null);
  assert.equal(s.sent.length, 1);

  // Manual skip on >= 24h order works; < 24h order rejected
  assert.equal(s.api.deliveryManualAction("skip", "o3"), false);
  assert.equal(s.api.deliveryManualAction("skip", "o2"), true);
  assert.deepEqual(s.sent[1], { type: "order.skipped", id: "o2" });
});

test("014-US3: deliveryToggleNpc flips NPC in deliveryDisabledNpcs and syncs settings & NPC controls", () => {
  const s = setup();
  assert.equal(s.disabledNpcs.has("betty"), false);
  assert.equal(s.api.deliveryToggleNpc("Betty"), false);
  assert.equal(s.disabledNpcs.has("betty"), true);
  assert.equal(s.saveSettingsCount(), 1);
  assert.equal(s.renderNpcControlsCount(), 1);

  assert.equal(s.api.deliveryToggleNpc("betty"), true);
  assert.equal(s.disabledNpcs.has("betty"), false);
  assert.equal(s.saveSettingsCount(), 2);
  assert.equal(s.renderNpcControlsCount(), 2);
});
