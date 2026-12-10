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
  const controls = {
    "delivery-tickets": { checked: true },
    "delivery-coins": { checked: true },
    "delivery-sfl": { checked: false },
    "delivery-profit-only": { checked: false },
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
    location: { href: "https://sunflower-land.com/play/" },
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
      deliveryConfig,
      deliveryHasCropkeeper,
      setPrices: p2p => { deliveryPrices.p2p = p2p; deliveryPrices.fetchedAt = Date.now(); },
      task: () => deliveryTask,
      saved: () => saving,
      clearSave: () => { saving = null; },
      resetCooldown: () => { nextDeliveryCheck = 0; },
    };
  `)(...Object.values(deps));
  return { api, game, ctx, controls, disabledNpcs, sent, logs, stops };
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

  // First tick sends o1
  assert.equal(s.api.tickDelivery(s.game), true);
  assert.deepEqual(s.sent, [{ type: "order.delivered", id: "o1", friendship: true }]);
  assert.equal(s.api.saved(), null);

  // Unconfirmed tick waits without resending
  assert.equal(s.api.tickDelivery(), true);
  assert.equal(s.sent.length, 1);

  // Confirm o1 -> immediately chains to o2
  orders[0].completedAt = now;
  assert.equal(s.api.tickDelivery(), true);
  assert.deepEqual(s.sent[1], { type: "order.delivered", id: "o2", friendship: true });
  assert.equal(s.api.saved(), null);

  // Confirm o2 -> o3 is not ready yet -> finishes and schedules save once
  orders[1].completedAt = now;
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

test("profitOnly: enforces P2P -10% Cost < Reward, allows non-P2P items for Coins/FLOWER, blocks non-P2P items for Ticket orders", () => {
  const now = Date.now();
  const s = setup({
    controls: {
      "delivery-profit-only": { checked: true },
      "delivery-sfl": { checked: true },
      "delivery-coins-per-flower": { value: "1000" },
      "delivery-max-ticket-cost": { value: "0.5" },
    },
  });
  // Without prices loaded yet -> blocks safely
  assert.equal(
    s.api.deliveryBlockedReason({ id: "p0", from: "betty", readyAt: now - 1, items: { Sunflower: 10 }, reward: { coins: 500 } }, s.game, s.api.deliveryConfig(), now),
    "Chưa có bảng giá P2P"
  );

  // Set P2P prices: Sunflower = 0.01 (0.009 after -10%), Egg = 0.2 (0.18 after -10%)
  s.api.setPrices({ Sunflower: 0.01, Egg: 0.2 });
  const cfg = s.api.deliveryConfig();

  // FLOWER order: 100 Sunflower => Cost = 0.90 < Reward 1.0 => OK; 120 Sunflower => Cost = 1.08 >= 1.0 => Blocked
  assert.equal(s.api.deliveryBlockedReason({ id: "f1", from: "grimbly", readyAt: now - 1, items: { Sunflower: 100 }, reward: { sfl: 1.0 } }, s.game, cfg, now), null);
  assert.match(s.api.deliveryBlockedReason({ id: "f2", from: "grimbly", readyAt: now - 1, items: { Sunflower: 120 }, reward: { sfl: 1.0 } }, s.game, cfg, now), /Lỗ/);

  // Coins order with non-P2P item ("Pumpkin Soup"): Cost = 0 + 10*0.009 = 0.09 < 0.50 (500 coins / 1000) => ALLOWED!
  assert.equal(s.api.deliveryBlockedReason({ id: "c1", from: "betty", readyAt: now - 1, items: { "Pumpkin Soup": 1, Sunflower: 10 }, reward: { coins: 500 } }, s.game, cfg, now), null);

  // Ticket order (bert = 2 tickets):
  // - With non-P2P item ("Pumpkin Soup") => BLOCKED specifically for tickets!
  assert.match(s.api.deliveryBlockedReason({ id: "t1", from: "bert", readyAt: now - 1, items: { "Pumpkin Soup": 1 }, reward: {} }, s.game, cfg, now), /không P2P/);
  // - Pure P2P items: 100 Sunflower => Cost = 0.90 / 2 = 0.45 <= 0.50 => ALLOWED
  assert.equal(s.api.deliveryBlockedReason({ id: "t2", from: "bert", readyAt: now - 1, items: { Sunflower: 100 }, reward: {} }, s.game, cfg, now), null);
  // - Pure P2P items: 10 Egg => Cost = 1.80 / 2 = 0.90 > 0.50 => BLOCKED
  assert.match(s.api.deliveryBlockedReason({ id: "t3", from: "bert", readyAt: now - 1, items: { Egg: 10 }, reward: {} }, s.game, cfg, now), /Đắt/);
});
