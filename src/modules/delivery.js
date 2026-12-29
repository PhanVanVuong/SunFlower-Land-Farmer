  let deliveryTask = null, nextDeliveryCheck = 0, deliveryRenderSig = "";
  let deliverySelectedOrderId = null, deliveryManualPoll = null;
  const DELIVERY_NPC_ANIMATION_BASE = "https://animations.sunflower-land.com/animated_webp";
  const DELIVERY_NPC_FALLBACK_ICON = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/npcs/silhouette.webp";
  const DELIVERY_NPC_URIS = Object.freeze({
    "pumpkin' pete": "0_v1_392_3_42_14_19_22_23_178_0_0_0_0_0_0_0_0_0_540_550",
    bert: "0_v1_392_1_184_185_187_188_23_424_0_0_0_0_0_0_0_0_0_545",
    finley: "0_v1_48_3_52_219_234_237_240_136_0_0_0_0_0_0_0_0_0_546",
    raven: "0_v1_392_193_192_0_0_34_123_196_0_0_0_0_0_189_190_0_0_0_554",
    miranda: "0_v1_48_1_201_85_0_34_23_87_0_0_86_0_0_0_0_0_0_540",
    finn: "0_v1_48_3_42_218_234_237_240_225",
    pharaoh: "0_v1_352_3_51_0_0_362_318_349_0_0_0_0_0_0_363",
    cornwell: "0_v1_392_1_180_181_182_34_183_0_0_179_0_0_0_0_0_177",
    timmy: "0_v1_392_1_42_137_18_41_103_0_0_0_0_105_0_0_0_0_0_541_549",
    tywin: "0_v1_392_1_42_33_36_34_45_0_0_0_0_0_0_0_0_0_0_542_548",
    jester: "0_v1_394_1_74_13_18_34_145_340_0_0_0_0_345_0_0_0_0_541",
    peggy: "0_v1_392_1_346_13_20_22_56_0_0_0_16",
    blacksmith: "0_v1_392_3_63_40_19_34_64",
    betty: "0_v1_392_1_6_13_18_22_56_0_0_0_0_0_0_0_0_0_0_540_550",
    corale: "0_v1_48_242_67_0_0_22_226",
    tango: "0_v1_48_243_42_0_0_22_96",
    "old salty": "0_v1_352_90_42_88_93_89_96_91_0_0_92_0_0_0_0_0_0_0_552",
    victoria: "0_v1_394_1_346_0_0_34_318_343_0_0_0_0_0_0_344_0_0_0_554",
    grimbly: "0_v1_392_4_63_14_35_22_64_0_0_0_0_0_0_0_0_0_0_0_551",
    grimtooth: "0_v1_392_4_63_13_19_22_64_424_0_0_0_0_0_0_0_0_0_0_551",
    grubnuk: "0_v1_393_4_42_40_20_22_96_0_0_0_0_0_0_0_0_0_0_0_551",
    gambit: "0_v1_394_4_51_66_20_34_103_341_0_0_0_0_0_0_0_0_0_539_551",
    gordo: "0_v1_393_4_51_104_20_22_56_0_0_0_0_0_0_0_0_0_0_0_551",
    guria: "0_v1_393_4_6_13_19_22_96_0_0_0_0_0_0_0_0_0_0_0_551",
  });
  const DELIVERY_CHAPTER_TICKETS = Object.freeze([
    Object.freeze({
      name: "Salt Rock",
      panelKey: "delivery-ticket-salt",
      icon: "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/salt_rock_ticket.webp",
      start: Date.parse("2026-05-04T00:00:00.000Z"),
      end: Date.parse("2026-08-03T00:00:00.000Z"),
    }),
    Object.freeze({
      name: "Shiny Feather",
      panelKey: "delivery-ticket-ascension",
      icon: "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/shiny_feather.webp",
      start: Date.parse("2026-08-03T00:00:00.000Z"),
      end: Date.parse("2026-11-02T00:00:00.000Z"),
    }),
    Object.freeze({
      name: "Duende Cap",
      panelKey: "delivery-ticket-duende",
      icon: "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/beetle_wing.webp",
      start: Date.parse("2026-11-02T00:00:00.000Z"),
      end: Date.parse("2027-02-01T00:00:00.000Z"),
    }),
  ]);
  const DELIVERY_DEFAULT_TICKET = Object.freeze({
    name: "Tickets",
    panelKey: "delivery-ticket",
    icon: "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/ticket.png",
  });
  function deliveryNpcAvatarUrls(npc) {
    const key = String(npc || "").trim().toLowerCase();
    const uri = DELIVERY_NPC_URIS[key];
    return uri ? [`${DELIVERY_NPC_ANIMATION_BASE}/${uri}/idle-small`, DELIVERY_NPC_FALLBACK_ICON] : [DELIVERY_NPC_FALLBACK_ICON];
  }
  function deliveryChapterTicketInfo(now = Date.now()) {
    const ts = Number(now);
    if (Number.isFinite(ts)) {
      for (const ch of DELIVERY_CHAPTER_TICKETS) {
        if (ts >= ch.start && ts < ch.end) return ch;
      }
    }
    return DELIVERY_DEFAULT_TICKET;
  }
  function deliveryHasOrderItems(order, game) {
    if (!order || !order.items || typeof order.items !== "object") return false;
    for (const [name, rawAmt] of Object.entries(order.items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") {
        if (Number(game?.balance || 0) < amount) return false;
        continue;
      }
      if (name === "coins") {
        if (Number(game?.coins || 0) < amount) return false;
        continue;
      }
      if (Number(game?.inventory?.[name] || 0) < amount) return false;
    }
    return true;
  }
  function deliveryManualDeliverBlockReason(order, game, now = Date.now()) {
    if (!order || !order.id) return "Đơn không hợp lệ";
    if (order.completedAt) return "Đã giao";
    if (Number(order.readyAt || 0) > now) return "Chưa đến giờ mở";
    const npc = String(order.from || "").toLowerCase();
    if (Number(order.reward?.sfl || 0) > 0 && game?.ban?.status === "investigating") return "Đơn FLOWER tạm khóa";
    if (DELIVERY_REPUTATION_NPCS.has(npc) && !deliveryHasCropkeeper(game, now)) return "Chưa đủ uy tín Cropkeeper";
    const items = order.items || {};
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") {
        if (Number(game?.balance || 0) < amount) return `Thiếu FLOWER (${Number(game?.balance || 0).toFixed(2)}/${amount})`;
        continue;
      }
      if (name === "coins") {
        if (Number(game?.coins || 0) < amount) return `Thiếu Coins (${Math.floor(Number(game?.coins || 0))}/${amount})`;
        continue;
      }
      const owned = Number(game?.inventory?.[name] || 0);
      if (owned < amount) return `Thiếu ${name} (${Math.floor(owned)}/${amount})`;
    }
    return null;
  }
  const DELIVERY_TICKET_REWARDS = {
    "pumpkin' pete": 1, bert: 2, miranda: 2, finley: 2, raven: 4,
    finn: 5, timmy: 5, cornwell: 3, tywin: 10, jester: 4, pharaoh: 6,
  };
  const DELIVERY_TICKET_SET = new Set(Object.keys(DELIVERY_TICKET_REWARDS));
  const DELIVERY_REPUTATION_NPCS = new Set(["grimtooth", "grubnuk", "gordo", "guria", "gambit"]);
  const DELIVERY_PRICES_KEY = "sfl-auto-farmer-prices-v1";
  const DELIVERY_PRICES_TTL = 15 * 60 * 1000;
  const DELIVERY_BETTY_SELL_PRICES = {
    Sunflower: 0.02, Potato: 0.14, Rhubarb: 0.24, Pumpkin: 0.4, Zucchini: 0.4,
    Carrot: 0.8, Yam: 0.8, Cabbage: 1.5, Broccoli: 1.5, Soybean: 2.3,
    Beetroot: 2.8, Pepper: 3, Cauliflower: 4.25, Parsnip: 6.5, Eggplant: 8,
    Corn: 9, Onion: 10, Radish: 9.5, Wheat: 7, Turnip: 8, Kale: 10,
    Artichoke: 12, Barley: 12, Saltwort: 50, "Crystal Leaf": 50,
    Rice: 320, Olive: 400,
    Tomato: 2, Lemon: 6, Blueberry: 12, Orange: 18, Apple: 25, Banana: 25,
    Celestine: 200, Lunara: 500, Duskberry: 1000,
    Grape: 240,
  };
  let deliveryPrices = { p2p: null, coinsPerFlower: 0, bestItem: "", fetchedAt: 0, loading: false, error: null };
  function deliveryBestCoinRate(p2p) {
    if (!p2p || typeof p2p !== "object") return { rate: 0, item: "" };
    let bestRatio = 0, bestItem = "";
    for (const [name, sell] of Object.entries(DELIVERY_BETTY_SELL_PRICES)) {
      const price = Number(p2p[name] || 0);
      if (price > 0 && sell > 0) {
        const ratio = sell / price;
        if (ratio > bestRatio) { bestRatio = ratio; bestItem = name; }
      }
    }
    return bestRatio > 0 ? { rate: Math.round(bestRatio), item: bestItem } : { rate: 0, item: "" };
  }
  function deliverySyncCoinsPerFlower(rate, prevRate = 0, force = false) {
    if (!(rate > 0)) return false;
    const cpfInput = uiEl("delivery-coins-per-flower");
    if (!cpfInput) return false;
    const cur = Number(cpfInput.value || 0);
    if (force || !cur || cur === 1219 || cur === 320 || (prevRate > 0 && cur === prevRate)) {
      cpfInput.value = String(rate);
      if (typeof saveSettings === "function") saveSettings();
      return true;
    }
    return false;
  }
  try {
    const cached = typeof localStorage !== "undefined" ? JSON.parse(localStorage.getItem(DELIVERY_PRICES_KEY) || "null") : null;
    if (cached && cached.p2p && typeof cached.p2p === "object" && Object.keys(cached.p2p).length) {
      deliveryPrices.p2p = cached.p2p;
      deliveryPrices.fetchedAt = Number(cached.fetchedAt || 0);
      const best = deliveryBestCoinRate(cached.p2p);
      if (best.rate > 0) {
        deliveryPrices.coinsPerFlower = best.rate;
        deliveryPrices.bestItem = best.item;
        deliverySyncCoinsPerFlower(best.rate, Number(cached.coinsPerFlower || 0), false);
      } else {
        deliveryPrices.coinsPerFlower = Number(cached.coinsPerFlower || 0);
        deliveryPrices.bestItem = typeof cached.bestItem === "string" ? cached.bestItem : "";
      }
    }
  } catch {}
  function saveDeliveryPricesCache() {
    try {
      localStorage.setItem(DELIVERY_PRICES_KEY, JSON.stringify({
        p2p: deliveryPrices.p2p,
        coinsPerFlower: deliveryPrices.coinsPerFlower,
        bestItem: deliveryPrices.bestItem,
        fetchedAt: deliveryPrices.fetchedAt,
      }));
    } catch {}
  }
  function updateDeliveryPriceMeta() {
    const el = uiEl("delivery-price-meta");
    if (!el) return;
    const count = deliveryPrices.p2p ? Object.keys(deliveryPrices.p2p).length : 0;
    if (deliveryPrices.loading && !count) { el.textContent = "Giá P2P: đang tải sfl.world..."; return; }
    if (count) {
      const time = deliveryPrices.fetchedAt ? new Date(deliveryPrices.fetchedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "cache";
      const ratePart = deliveryPrices.coinsPerFlower > 0
        ? ` · 1🌸=${deliveryPrices.coinsPerFlower}${deliveryPrices.bestItem ? ` · ${deliveryPrices.bestItem}` : ""}`
        : "";
      el.textContent = `Giá P2P: ${count} món${ratePart} · ${time}${deliveryPrices.error ? " (lỗi cập nhật)" : ""}`;
    } else {
      el.textContent = deliveryPrices.error ? `Giá P2P: ${deliveryPrices.error}` : "Giá P2P: chưa tải được.";
    }
  }
  function refreshDeliveryPrices(force = false) {
    const now = Date.now();
    if (deliveryPrices.loading) return;
    if (!force && deliveryPrices.p2p && deliveryPrices.coinsPerFlower > 0 && now - deliveryPrices.fetchedAt < DELIVERY_PRICES_TTL) return;
    if (typeof GM_xmlhttpRequest !== "function") {
      deliveryPrices.error = "thiếu GM_xmlhttpRequest";
      updateDeliveryPriceMeta();
      return;
    }
    deliveryPrices.loading = true;
    deliveryPrices.error = null;
    updateDeliveryPriceMeta();
    GM_xmlhttpRequest({
      method: "GET",
      url: "https://sfl.world/api/v1/prices",
      timeout: 10000,
      onload: res => {
        try {
          const parsed = JSON.parse(res.responseText);
          const p2p = parsed?.data?.p2p;
          if (p2p && typeof p2p === "object" && Object.keys(p2p).length) {
            const prevRate = deliveryPrices.coinsPerFlower;
            deliveryPrices.p2p = p2p;
            deliveryPrices.fetchedAt = Date.now();
            deliveryPrices.error = null;
            const best = deliveryBestCoinRate(p2p);
            if (best.rate > 0) {
              deliveryPrices.coinsPerFlower = best.rate;
              deliveryPrices.bestItem = best.item;
              deliverySyncCoinsPerFlower(best.rate, prevRate, force);
            }
            saveDeliveryPricesCache();
            deliveryRenderSig = "";
            nextDeliveryCheck = 0;
          } else {
            deliveryPrices.error = "dữ liệu trống";
          }
        } catch {
          deliveryPrices.error = "lỗi đọc JSON";
        }
        deliveryPrices.loading = false;
        updateDeliveryPriceMeta();
      },
      onerror: () => {
        deliveryPrices.error = "không kết nối được sfl.world";
        deliveryPrices.loading = false;
        updateDeliveryPriceMeta();
      },
      ontimeout: () => {
        deliveryPrices.error = "quá thời gian tải giá";
        deliveryPrices.loading = false;
        updateDeliveryPriceMeta();
      },
    });
  }
  updateDeliveryPriceMeta();
  let deliveryCookRequest = null, deliverySaltRequest = null;
  const deliveryCookBlocked = new Map();
  const DELIVERY_CAT_ORDER = { sfl: 0, coins: 1, ticket: 2 };
  const DELIVERY_SKILL_RANKS = {
    "Betty's Friend": [0.3, 0.45, 0.6],
    "Victoria's Secretary": [0.5, 0.75, 1.0],
    "Forge-Ward Profits": [0.2, 0.3, 0.4],
    "Fruity Profit": [0.5, 0.75, 1.0],
    "Fishy Fortune": [1, 1.25, 1.5],
    "Nom Nom": [0.1, 0.3, 0.5],
  };
  const DELIVERY_FRUITS = new Set(["Tomato", "Lemon", "Blueberry", "Orange", "Apple", "Banana", "Celestine", "Lunara", "Duskberry"]);
  const DELIVERY_CAKES = new Set(["Sunflower Cake", "Potato Cake", "Pumpkin Cake", "Carrot Cake", "Cabbage Cake", "Beetroot Cake", "Cauliflower Cake", "Parsnip Cake", "Eggplant Cake", "Radish Cake", "Wheat Cake", "Orange Cake", "Honey Cake", "Lemon Cheesecake", "Truffle Cake"]);
  const DELIVERY_FACTION_CROWNS = { bumpkins: "Bumpkin Crown", goblins: "Goblin Crown", nightshades: "Nightshade Crown", sunflorians: "Sunflorian Crown" };
  const DELIVERY_COOK_RECIPES = {"Furikake Sprinkle":["firepit",{"Fish Flake":1,"Seaweed":1}],"Mashed Potato":["firepit",{"Potato":8}],"Pumpkin Soup":["firepit",{"Pumpkin":10}],"Reindeer Carrot":["firepit",{"Carrot":5}],"Mushroom Soup":["firepit",{"Wild Mushroom":5}],"Popcorn":["firepit",{"Sunflower":100,"Corn":5}],"Bumpkin Broth":["firepit",{"Carrot":10,"Cabbage":5}],"Cabbers n Mash":["firepit",{"Mashed Potato":10,"Cabbage":20}],"Boiled Eggs":["firepit",{"Egg":10}],"Kale Stew":["firepit",{"Kale":10}],"Kale Omelette":["firepit",{"Egg":40,"Kale":5}],"Gumbo":["firepit",{"Potato":50,"Pumpkin":30,"Carrot":20,"Red Snapper":3}],"Rapid Roast":["firepit",{"Magic Mushroom":1,"Pumpkin":40}],"Saltbite":["firepit",{"Saltwort":10}],"Crystal Cookie":["firepit",{"Crystal Leaf":10}],"Fried Tofu":["firepit",{"Soybean":15,"Sunflower":200}],"Rice Bun":["firepit",{"Rice":2,"Wheat":50}],"Antipasto":["firepit",{"Olive":2,"Grape":2}],"Pizza Margherita":["firepit",{"Tomato":30,"Cheese":5,"Wheat":20}],"Rhubarb Tart":["firepit",{"Rhubarb":3}],"Ember-Roasted Truffle Potatoes":["firepit",{"Truffle":1,"Potato":30}],"Surimi Rice Bowl":["kitchen",{"Fish Stick":1,"Rice":1,"Onion":1}],"Creamy Crab Bite":["kitchen",{"Crab Stick":1,"Cheese":3}],"Crimstone Infused Fish Oil":["kitchen",{"Fish Oil":1,"Crimstone":1}],"Sunflower Crunch":["kitchen",{"Sunflower":300}],"Mushroom Jacket Potatoes":["kitchen",{"Wild Mushroom":10,"Potato":5}],"Fruit Salad":["kitchen",{"Apple":1,"Orange":1,"Blueberry":1}],"Pancakes":["kitchen",{"Wheat":10,"Egg":10,"Honey":6}],"Roast Veggies":["kitchen",{"Cauliflower":15,"Carrot":10}],"Cauliflower Burger":["kitchen",{"Cauliflower":15,"Wheat":5}],"Club Sandwich":["kitchen",{"Sunflower":100,"Carrot":25,"Wheat":5}],"Bumpkin Salad":["kitchen",{"Beetroot":20,"Parsnip":10}],"Bumpkin ganoush":["kitchen",{"Eggplant":30,"Potato":50,"Parsnip":10}],"Goblin's Treat":["kitchen",{"Pumpkin":10,"Radish":20,"Cabbage":10}],"Chowder":["kitchen",{"Beetroot":10,"Wheat":10,"Parsnip":5,"Anchovy":3}],"Bumpkin Roast":["kitchen",{"Mashed Potato":20,"Roast Veggies":5}],"Goblin Brunch":["kitchen",{"Boiled Eggs":5,"Goblin's Treat":1}],"Beetroot Blaze":["kitchen",{"Magic Mushroom":2,"Beetroot":50}],"Steamed Red Rice":["kitchen",{"Rice":3,"Beetroot":50}],"Tofu Scramble":["kitchen",{"Soybean":20,"Egg":20,"Cauliflower":10}],"Fried Calamari":["kitchen",{"Sunflower":200,"Wheat":15,"Squid":1}],"Fish Burger":["kitchen",{"Beetroot":10,"Wheat":10,"Horse Mackerel":1}],"Fish Omelette":["kitchen",{"Egg":40,"Surgeonfish":1,"Butterflyfish":2}],"Ocean's Olive":["kitchen",{"Olive Flounder":1,"Olive":2}],"Seafood Basket":["kitchen",{"Blowfish":2,"Napoleanfish":2,"Sunfish":2}],"Fish n Chips":["kitchen",{"Fancy Fries":1,"Halibut":1}],"Sushi Roll":["kitchen",{"Angelfish":1,"Seaweed":1,"Rice":2}],"Caprese Salad":["kitchen",{"Cheese":1,"Tomato":25,"Kale":20}],"Spaghetti al Limone":["kitchen",{"Wheat":10,"Lemon":15,"Cheese":3}],"Creamy Truffle Risotto":["kitchen",{"Truffle":8,"Rice":3,"Wild Mushroom":5}],"Apple Pie":["bakery",{"Apple":5,"Wheat":10,"Egg":20}],"Orange Cake":["bakery",{"Orange":5,"Egg":30,"Wheat":10}],"Kale & Mushroom Pie":["bakery",{"Wild Mushroom":10,"Kale":5,"Wheat":5}],"Sunflower Cake":["bakery",{"Sunflower":1000,"Wheat":10,"Egg":30}],"Honey Cake":["bakery",{"Honey":10,"Wheat":10,"Egg":20}],"Potato Cake":["bakery",{"Potato":500,"Wheat":10,"Egg":30}],"Pumpkin Cake":["bakery",{"Pumpkin":130,"Wheat":10,"Egg":30}],"Cornbread":["bakery",{"Corn":15,"Wheat":5,"Egg":10}],"Carrot Cake":["bakery",{"Carrot":120,"Wheat":10,"Egg":30}],"Cabbage Cake":["bakery",{"Cabbage":90,"Wheat":10,"Egg":30}],"Beetroot Cake":["bakery",{"Beetroot":100,"Wheat":10,"Egg":30}],"Cauliflower Cake":["bakery",{"Cauliflower":60,"Wheat":10,"Egg":30}],"Parsnip Cake":["bakery",{"Parsnip":45,"Wheat":10,"Egg":30}],"Eggplant Cake":["bakery",{"Eggplant":30,"Wheat":10,"Egg":30}],"Radish Cake":["bakery",{"Radish":25,"Wheat":10,"Egg":30}],"Wheat Cake":["bakery",{"Wheat":35,"Egg":30}],"Lemon Cheesecake":["bakery",{"Lemon":20,"Cheese":5,"Egg":40}],"Truffle Cake":["bakery",{"Truffle":15,"Wheat":30,"Egg":30,"Honey":5}],"Blueberry Jam":["deli",{"Blueberry":5}],"Fermented Carrots":["deli",{"Carrot":20}],"Sauerkraut":["deli",{"Cabbage":20}],"Fancy Fries":["deli",{"Sunflower":500,"Potato":500}],"Fermented Fish":["deli",{"Tuna":6}],"Shroom Syrup":["deli",{"Magic Mushroom":3,"Honey":20}],"Cheese":["deli",{"Milk":3}],"Blue Cheese":["deli",{"Cheese":2,"Blueberry":10}],"Honey Cheddar":["deli",{"Cheese":3,"Honey":5}],"Purple Smoothie":["smoothie",{"Blueberry":5,"Cabbage":10}],"Orange Juice":["smoothie",{"Orange":5}],"Apple Juice":["smoothie",{"Apple":5}],"Power Smoothie":["smoothie",{"Blueberry":10,"Kale":5}],"Bumpkin Detox":["smoothie",{"Apple":5,"Orange":5,"Carrot":10}],"Banana Blast":["smoothie",{"Banana":10,"Egg":10}],"Grape Juice":["smoothie",{"Grape":5,"Radish":20}],"The Lot":["smoothie",{"Blueberry":1,"Orange":1,"Grape":1,"Apple":1,"Banana":1}],"Carrot Juice":["smoothie",{"Carrot":30}],"Quick Juice":["smoothie",{"Sunflower":50,"Pumpkin":40}],"Slow Juice":["smoothie",{"Grape":10,"Kale":100}],"Sour Shake":["smoothie",{"Lemon":20}],"Refined Salt":["spice",{"Salt":10}]};
  function deliveryHasVip(game, now = Date.now()) {
    const vip = game?.vip;
    return Boolean(vip?.bundles?.some(b => Number(b?.expiresAt || 0) > now) ||
      Number(vip?.expiresAt || 0) > now || Number(vip?.trialStartedAt || 0) + 7 * 86400000 > now ||
      game?.inventory?.["Lifetime Farmer Banner"]);
  }
  function deliverySkillBonus(game, skillName) {
    const ranks = DELIVERY_SKILL_RANKS[skillName];
    const raw = game?.bumpkin?.skills?.[skillName];
    const lvl = raw === true ? 1 : Number(raw || 0);
    return ranks && lvl > 0 ? (ranks[Math.min(lvl, ranks.length) - 1] || 0) : 0;
  }
  function deliveryWearableActive(game, name) {
    const eq = game?.bumpkin?.equipped;
    return Boolean(eq && Object.values(eq).includes(name));
  }
  function deliveryHasDoubleDelivery(game, npc, now = Date.now()) {
    const dateKey = new Date(now).toISOString().slice(0, 10);
    const completedAt = game?.npcs?.[npc]?.deliveryCompletedAt;
    if (completedAt && new Date(completedAt).toISOString().slice(0, 10) === dateKey) return false;
    const cal = game?.calendar;
    if (Array.isArray(cal?.dates) && cal.dates.some(d => d?.name === "doubleDelivery" && d?.date === dateKey)) return true;
    const started = Number(cal?.doubleDelivery?.startedAt || 0);
    return started > 0 && now >= started && now - started < 86400000;
  }
  function deliveryRecipeInfo(name) {
    const entry = DELIVERY_COOK_RECIPES[name];
    if (entry) return { kind: entry[0], recipe: name, ingredients: entry[1] };
    if (typeof FERMENTATION_STATIC_RECIPES !== "undefined" && FERMENTATION_STATIC_RECIPES[name]) {
      return { kind: "fermentation", recipe: name, ingredients: FERMENTATION_STATIC_RECIPES[name][1] };
    }
    if (typeof name === "string" && name.startsWith("Aged ") && name.length > 5) {
      const fish = name.slice(5);
      return { kind: "aging", recipe: fish, ingredients: { [fish]: 1, Salt: 1 } };
    }
    return null;
  }
  function deliveryRecipeCost(name, prices, depth = 0, coinsPerFlower = 320) {
    if (!prices || depth > 3) return 0;
    const info = deliveryRecipeInfo(name);
    if (!info) return 0;
    let sum = 0;
    for (const [ing, qty] of Object.entries(info.ingredients)) {
      if (ing === "coins") { sum += qty / coinsPerFlower; continue; }
      const unit = Number(prices[ing]);
      if (Number.isFinite(unit) && unit > 0) sum += qty * unit * 0.9;
      else if (deliveryRecipeInfo(ing)) sum += qty * deliveryRecipeCost(ing, prices, depth + 1, coinsPerFlower);
    }
    return sum;
  }
  function deliveryEffectiveReward(order, game, now = Date.now(), coinsPerFlower = 320) {
    const cat = deliveryOrderCategory(order);
    const npc = String(order?.from || "").toLowerCase();
    const itemNames = Object.keys(order?.items || {});
    const isDouble = game ? deliveryHasDoubleDelivery(game, npc, now) : false;
    if (cat === "ticket") {
      let tickets = DELIVERY_TICKET_REWARDS[npc] || 1;
      let boosted = false;
      if (game && deliveryHasVip(game, now)) { tickets += 2; boosted = true; }
      if (isDouble) { tickets *= 2; boosted = true; }
      return { cat, tickets, rewardCoins: 0, rewardSfl: 0, rewardFlower: 0, boosted };
    }
    let mul = 1;
    const hasCoins = Number(order?.reward?.coins || 0) > 0;
    if (game) {
      if (hasCoins && npc === "betty") mul += deliverySkillBonus(game, "Betty's Friend");
      if (hasCoins && npc === "victoria") mul += deliverySkillBonus(game, "Victoria's Secretary");
      if (hasCoins && npc === "blacksmith") mul += deliverySkillBonus(game, "Forge-Ward Profits");
      if (hasCoins && npc === "tango" && itemNames.some(n => DELIVERY_FRUITS.has(n))) mul += deliverySkillBonus(game, "Fruity Profit");
      if (hasCoins && npc === "corale") mul += deliverySkillBonus(game, "Fishy Fortune");
      if (itemNames.some(n => Boolean(DELIVERY_COOK_RECIPES[n]))) mul += deliverySkillBonus(game, "Nom Nom");
      if (itemNames.some(n => DELIVERY_CAKES.has(n)) && deliveryWearableActive(game, "Chef Apron")) mul += 0.2;
      const crown = DELIVERY_FACTION_CROWNS[game.faction?.name];
      if (crown && deliveryWearableActive(game, crown)) mul += 0.25;
      if (isDouble) mul *= 2;
    }
    const rewardSfl = cat === "sfl" ? Number(order?.reward?.sfl || 0) * mul : 0;
    const rewardCoins = cat === "coins" ? Number(order?.reward?.coins || 0) * mul : 0;
    const rewardFlower = cat === "sfl" ? rewardSfl : rewardCoins / coinsPerFlower;
    return { cat, tickets: 0, rewardCoins, rewardSfl, rewardFlower, boosted: mul > 1 };
  }
  function deliveryOrderEconomics(order, prices, coinsPerFlower, game = null, now = Date.now()) {
    const items = order?.items || {};
    let cost = 0, hasUnpriced = false, expensiveOwnedItem = null, expensiveOwnedCost = 0;
    const unpricedItems = [];
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") { cost += amount; continue; }
      if (name === "coins") { cost += amount / coinsPerFlower; continue; }
      const unit = prices ? Number(prices[name]) : NaN;
      if (Number.isFinite(unit) && unit > 0) {
        cost += amount * unit * 0.9; // sfl.world P2P -10% tax
      } else {
        hasUnpriced = true;
        unpricedItems.push(name);
        const recipeCost = prices && deliveryRecipeInfo(name) ? deliveryRecipeCost(name, prices, 0, coinsPerFlower) * amount : 0;
        if (recipeCost > 0) {
          cost += recipeCost;
          if (game && Number(game.inventory?.[name] || 0) >= amount && recipeCost > 1 && !expensiveOwnedItem) {
            expensiveOwnedItem = name;
            expensiveOwnedCost = recipeCost;
          }
        }
      }
    }
    const rew = deliveryEffectiveReward(order, game, now, coinsPerFlower);
    const costPerTicket = rew.tickets > 0 ? cost / rew.tickets : 0;
    const profit = rew.cat === "ticket" ? 0 : rew.rewardFlower - cost;
    return {
      cat: rew.cat, cost, hasUnpriced, unpricedItems,
      expensiveOwnedItem, expensiveOwnedCost,
      rewardFlower: rew.rewardFlower, tickets: rew.tickets,
      costPerTicket, profit, boosted: rew.boosted,
    };
  }
  function deliveryHasCropkeeper(game, now = Date.now()) {
    if (deliveryHasVip(game, now)) return true;
    let pts = 0;
    const island = game?.island?.type || "basic";
    if (island !== "basic") pts += 100;
    if (island !== "basic" && island !== "spring") pts += 50;
    if (island !== "basic" && island !== "spring" && island !== "desert") pts += 50;
    if (game?.discord?.verified) pts += 50;
    if (game?.verified || game?.faceRecognition?.history?.some(e => e?.event === "succeeded")) pts += 100;
    const exp = Number(game?.bumpkin?.experience || 0);
    const asc = Number(game?.island?.ascensionLevel || 0);
    if (asc > 0 || exp >= 14405) pts += 50;
    if (asc > 0 || exp >= 480405) pts += 150;
    if (game?.buds && Object.keys(game.buds).length > 0) pts += 300;
    return pts >= 600;
  }
  function deliveryOrderCategory(order) {
    const npc = String(order?.from || "").toLowerCase();
    if (DELIVERY_TICKET_SET.has(npc)) return "ticket";
    if (Number(order?.reward?.sfl || 0) > 0) return "sfl";
    if (Number(order?.reward?.coins || 0) > 0) return "coins";
    return "ticket";
  }
  function deliveryConfig() {
    const rawBlacklist = String(uiEl("delivery-blacklist")?.value || "");
    const blacklist = new Set(rawBlacklist.split(/[\n,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean));
    const maxCoinsRaw = Number(uiEl("delivery-max-coins")?.value || 0);
    const maxCoins = Number.isFinite(maxCoinsRaw) && maxCoinsRaw > 0 ? Math.floor(maxCoinsRaw) : 0;
    const defaultCpf = deliveryPrices.coinsPerFlower > 0 ? deliveryPrices.coinsPerFlower : 320;
    const cpfRaw = Number(uiEl("delivery-coins-per-flower")?.value || defaultCpf);
    const coinsPerFlower = Number.isFinite(cpfRaw) && cpfRaw >= 1 ? cpfRaw : defaultCpf;
    const maxTicketRaw = Number(uiEl("delivery-max-ticket-cost")?.value ?? 0.5);
    const maxTicketCost = Number.isFinite(maxTicketRaw) && maxTicketRaw > 0 ? maxTicketRaw : 0;
    return {
      ticket: Boolean(uiEl("delivery-tickets")?.checked),
      coins: Boolean(uiEl("delivery-coins")?.checked),
      sfl: Boolean(uiEl("delivery-sfl")?.checked),
      profitOnly: Boolean(uiEl("delivery-profit-only")?.checked),
      autoCook: Boolean(uiEl("delivery-auto-cook")?.checked),
      autoSkip: Boolean(uiEl("delivery-auto-skip")?.checked),
      coinsPerFlower,
      maxTicketCost,
      prices: deliveryPrices.p2p,
      allowSflCost: Boolean(uiEl("delivery-allow-sfl-cost")?.checked),
      maxCoins,
      blacklist,
      disabledNpcs: typeof deliveryDisabledNpcs !== "undefined" ? deliveryDisabledNpcs : new Set(),
    };
  }
  function deliveryBlockedReason(order, game, cfg, now = Date.now(), precomputedEcon = null) {
    if (!order || !order.id) return "Đơn không hợp lệ";
    if (order.completedAt) return "Đã giao";
    if (Number(order.readyAt || 0) > now) return "Chưa đến giờ mở";
    const npc = String(order.from || "").toLowerCase();
    const cat = deliveryOrderCategory(order);
    if (!cfg[cat]) return `Tắt nhóm ${cat === "ticket" ? "Vé sự kiện" : cat === "coins" ? "Coins" : "FLOWER"}`;
    if (cfg.disabledNpcs.has(npc)) return "Đã tắt NPC này";
    if (Number(order.reward?.sfl || 0) > 0 && game?.ban?.status === "investigating") return "Đơn FLOWER tạm khóa";
    if (DELIVERY_REPUTATION_NPCS.has(npc) && !deliveryHasCropkeeper(game, now)) return "Chưa đủ uy tín Cropkeeper";
    const items = order.items || {};
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") { if (!cfg.allowSflCost) return "Chặn đơn đòi FLOWER"; continue; }
      if (name === "coins") { if (amount > cfg.maxCoins) return `Đòi ${amount} Coins (> ${cfg.maxCoins})`; continue; }
      if (cfg.blacklist.has(name.toLowerCase())) return `Vật phẩm cấm: ${name}`;
    }
    if (cfg.profitOnly) {
      if (!cfg.prices || !Object.keys(cfg.prices).length) return "Chưa có bảng giá P2P";
      const econ = precomputedEcon || deliveryOrderEconomics(order, cfg.prices, cfg.coinsPerFlower, game, now);
      if (econ.expensiveOwnedItem) return `Món kho đắt (${econ.expensiveOwnedItem}: ${econ.expensiveOwnedCost.toFixed(2)} > 1🌸)`;
      if (cat === "ticket") {
        if (cfg.maxTicketCost > 0 && econ.costPerTicket > cfg.maxTicketCost)
          return `Đắt (${econ.costPerTicket.toFixed(2)} > ${cfg.maxTicketCost}🌸/vé)`;
      } else if (econ.cost >= econ.rewardFlower) {
        return `Lỗ (${econ.cost.toFixed(2)} ≥ ${econ.rewardFlower.toFixed(2)}🌸)`;
      }
    }
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") {
        if (Number(game?.balance || 0) < amount) return `Thiếu FLOWER (${Number(game?.balance || 0).toFixed(2)}/${amount})`;
        continue;
      }
      if (name === "coins") {
        if (Number(game?.coins || 0) < amount) return `Thiếu Coins (${Math.floor(Number(game?.coins || 0))}/${amount})`;
        continue;
      }
      const owned = Number(game?.inventory?.[name] || 0);
      if (owned < amount) return `Thiếu ${name} (${Math.floor(owned)}/${amount})`;
    }
    return null;
  }
  function deliveryCanSkipOrder(order, now = Date.now()) {
    if (!order || !order.id || order.completedAt) return false;
    if (Number(order.readyAt || 0) > now) return false;
    const created = Number(order.createdAt || 0);
    return created > 0 && now - created >= 86400000;
  }
  function deliverySkipReason(order, game, cfg, now = Date.now()) {
    if (!cfg.autoSkip || !deliveryCanSkipOrder(order, now)) return null;
    const npc = String(order.from || "").toLowerCase();
    if (cfg.disabledNpcs.has(npc)) return "NPC đã tắt";
    const items = order.items || {};
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl" && !cfg.allowSflCost) return "Đòi FLOWER";
      if (name === "coins" && amount > cfg.maxCoins) return "Vượt trần Coins";
      if (name !== "sfl" && name !== "coins" && cfg.blacklist.has(name.toLowerCase())) return `Vật phẩm cấm: ${name}`;
    }
    if (cfg.profitOnly && cfg.prices && Object.keys(cfg.prices).length) {
      const cat = deliveryOrderCategory(order);
      const econ = deliveryOrderEconomics(order, cfg.prices, cfg.coinsPerFlower, game, now);
      if (cat === "ticket") {
        if (cfg.maxTicketCost > 0 && econ.costPerTicket > cfg.maxTicketCost) return "Vé quá đắt";
      } else if (econ.cost >= econ.rewardFlower) {
        return "Đơn lỗ";
      }
    }
    return null;
  }
  function deliverySortOrders(orders, game, cfg, now = Date.now()) {
    const scored = orders.map((order, idx) => ({
      order, idx,
      cat: deliveryOrderCategory(order),
      econ: deliveryOrderEconomics(order, cfg.prices, cfg.coinsPerFlower, game, now),
    }));
    scored.sort((a, b) => {
      const ca = DELIVERY_CAT_ORDER[a.cat] ?? 9, cb = DELIVERY_CAT_ORDER[b.cat] ?? 9;
      if (ca !== cb) return ca - cb;
      if (a.cat === "ticket") {
        const diff = a.econ.costPerTicket - b.econ.costPerTicket;
        if (Math.abs(diff) > 1e-9) return diff;
      } else {
        const diff = b.econ.profit - a.econ.profit;
        if (Math.abs(diff) > 1e-9) return diff;
      }
      return a.idx - b.idx;
    });
    return scored;
  }
  function deliveryItemIcons(name) {
    const raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
    const ga = "https://sunflower-land.com/game-assets";
    if (name === "coins") return [`${ga}/ui/coins.png`, `${raw}/icons/coins.webp`];
    if (name === "sfl") return [`${raw}/icons/flower_token.webp`];
    const urls = [];
    const add = u => { if (u && !urls.includes(u)) urls.push(u); };
    if (typeof cookingIcon === "function") add(cookingIcon(name));
    if (typeof fermentationIcon === "function") add(fermentationIcon(name));
    const isPrimeAged = name.startsWith("Prime Aged ");
    const isAged = !isPrimeAged && name.startsWith("Aged ");
    const fishName = isPrimeAged ? name.slice(11) : isAged ? name.slice(5) : name;
    if (isPrimeAged || isAged) {
      const kebab = fishName.toLowerCase().replace(/\s+/g, "-");
      add(`${raw}/fish/aged/generated/${isPrimeAged ? "prime-aged" : "aged"}-${kebab}.webp`);
    }
    const specialFish = {
      Butterflyfish: "butterfly_fish.png",
      "Sea Horse": "seahorse.png",
      Napoleanfish: "napoleonfish.png",
      "Giant Isopod": "isopod.webp",
      "Longhorn Cowfish": "cow_fish.webp",
      Angelfish: "angel_fish.png",
      Parrotfish: "parrot_fish.png",
      Weakfish: "weak_fish.png",
      Cobia: "copia.png",
    };
    if (fishName === "Giant Isopod") {
      add(`${ga}/crustaceans/isopod.webp`);
      add(`${raw}/fish/isopod.webp`);
    } else if (specialFish[fishName]) {
      add(`${raw}/fish/${specialFish[fishName]}`);
    } else if (isAged || isPrimeAged || (typeof SALT_FISH_NAMES !== "undefined" && SALT_FISH_NAMES.includes(fishName))) {
      const fSlug = (typeof SALT_FISH_ICONS !== "undefined" && SALT_FISH_ICONS[fishName]) || fishName.toLowerCase().replace(/\s+/g, "_");
      add(`${raw}/fish/${fSlug}.png`);
      add(`${raw}/fish/${fSlug}.webp`);
    }
    const special = {
      Earthworm: `${raw}/composters/earthworm.png`,
      Grub: `${raw}/composters/grub.png`,
      "Red Wiggler": `${raw}/composters/red_wiggler.png`,
      Apple: `${raw}/resources/apple.png`,
      Blueberry: `${raw}/resources/blueberry.png`,
      Orange: `${raw}/resources/orange.png`,
      Banana: `${raw}/resources/banana.png`,
      Tomato: `${raw}/fruit/tomato/tomato.webp`,
      Lemon: `${raw}/resources/lemon.webp`,
      Celestine: `${raw}/fruit/celestine/celestine.webp`,
      Lunara: `${raw}/fruit/lunara/lunara.webp`,
      Duskberry: `${raw}/fruit/duskberry/duskberry.webp`,
      Grape: `${raw}/greenhouse/grape.webp`,
      Olive: `${raw}/greenhouse/olive.webp`,
      Rice: `${raw}/greenhouse/rice.webp`,
      Seaweed: `${raw}/sfts/treasure/seaweed.webp`,
      Crab: `${ga}/resources/treasures/crab.png`,
      Starfish: `${ga}/resources/treasures/starfish.png`,
      Coral: `${ga}/resources/treasures/coral.png`,
      "Sea Cucumber": `${ga}/resources/treasures/sea_cucumber.png`,
      "Clam Shell": `${ga}/resources/treasures/clam_shell.webp`,
      Sand: `${ga}/resources/treasures/sand.webp`,
      "Pirate Bounty": `${ga}/resources/treasures/pirate_bounty.webp`,
      "Old Bottle": `${raw}/sfts/treasure/old_bottle.png`,
      "Camel Bone": `${raw}/resources/camel_bone.webp`,
      Pearl: `${raw}/sfts/treasure/pearl.webp`,
      Pipi: `${raw}/sfts/treasure/pipi.webp`,
      Hieroglyph: `${raw}/resources/hieroglyph.webp`,
      Scarab: `${raw}/resources/scarab.webp`,
      Vase: `${raw}/resources/vase.webp`,
      "Cockle Shell": `${raw}/resources/cockle_shell.webp`,
      "Amber Fossil": `${raw}/icons/amber_fossil.webp`,
      "Dinosaur Bone": `${raw}/sfts/dinosaur_bone.webp`,
      "Wooden Compass": `${raw}/sfts/treasure/wooden_compass.webp`,
      "Iron Compass": `${raw}/sfts/treasure/iron_compass.webp`,
      "Emerald Compass": `${raw}/sfts/treasure/emerald_compass.webp`,
      "Treasure Map": `${raw}/sfts/treasure/treasure_map.webp`,
      "Sprout Mix": `${raw}/composters/sprout_mix.png`,
      "Rapid Root": `${raw}/composters/rapid_root.png`,
      "Fruitful Blend": `${raw}/composters/fruitful_blend.png`,
      "Fishing Lure": `${raw}/composters/fishing_lure.png`,
      "Kernel Blend": `${ga}/animals/foods/kernel_blend_v2.webp`,
      Hay: `${ga}/animals/foods/hay.webp`,
      NutriBarley: `${ga}/animals/foods/nutri_barley_v2.webp`,
      "Mixed Grain": `${ga}/animals/foods/mixed_grain_v2.webp`,
      "Barn Delight": `${ga}/animals/foods/barn_delight.webp`,
      Omnifeed: `${ga}/animals/foods/omnifeed.webp`,
      Axe: `${ga}/tools/axe.png`,
      Pickaxe: `${ga}/tools/wood_pickaxe.png`,
      "Stone Pickaxe": `${ga}/tools/stone_pickaxe.png`,
      "Iron Pickaxe": `${ga}/tools/iron_pickaxe.png`,
      "Gold Pickaxe": `${ga}/tools/gold_pickaxe.png`,
      Rod: `${ga}/tools/fishing_rod.png`,
      Shovel: `${ga}/tools/shovel.png`,
      "Rusty Shovel": `${ga}/tools/rusty_shovel.png`,
      "Power Shovel": `${ga}/tools/power_shovel.png`,
      "Sand Shovel": `${ga}/tools/sand_shovel.png`,
      "Sand Drill": `${raw}/icons/drill.png`,
      "Oil Drill": `${raw}/icons/oil_drill.webp`,
      "Salt Rake": `${ga}/tools/salt_rake.webp`,
      "Crab Pot": `${ga}/tools/crab_pot.webp`,
      "Mariner Pot": `${ga}/tools/mariner_pot.webp`,
      Hammer: `${ga}/tools/hammer.png`,
      Acorn: `${ga}/resources/acorn.webp`,
      Ruffroot: `${ga}/resources/ruffroot.webp`,
      Moonfur: `${ga}/resources/moonfur.webp`,
      "Chewed Bone": `${ga}/resources/chewed_bone.webp`,
      Ribbon: `${ga}/resources/ribbon.webp`,
      "Frost Pebble": `${ga}/resources/frost_pebble.webp`,
      "Fossil Shell": `${ga}/resources/fossil_shell.webp`,
      "Wild Grass": `${ga}/resources/wild_grass.webp`,
      Egg: `${ga}/resources/animals/egg.png`,
      Milk: `${ga}/resources/animals/milk.webp`,
      Leather: `${ga}/resources/animals/leather.webp`,
      Wool: `${ga}/resources/animals/wool.webp`,
      "Merino Wool": `${ga}/resources/animals/merino_wool.webp`,
      Feather: `${ga}/resources/animals/feather.webp`,
      Honey: `${raw}/resources/honey.png`,
      Salt: `${raw}/resources/salt.webp`,
      "Refined Salt": `${raw}/resources/refined_salt.webp`,
      Wood: `${ga}/resources/wood.png`,
      Stone: `${ga}/resources/stone.png`,
      Iron: `${raw}/resources/iron_ore.png`,
      Gold: `${raw}/resources/gold_ore.png`,
      Crimstone: `${raw}/resources/crimstone.png`,
      Sunstone: `${raw}/resources/sunstone/sunstone.png`,
      Oil: `${raw}/resources/oil.webp`,
      Obsidian: `${raw}/resources/obsidian.webp`,
      "Wild Mushroom": `${ga}/resources/wild_mushroom.png`,
      "Magic Mushroom": `${ga}/resources/magic_mushroom.png`,
      Truffle: `${raw}/resources/truffle.webp`,
      "Heart Leaf": `${ga}/resources/heartleaf.webp`,
      "Heart leaf": `${ga}/resources/heartleaf.webp`,
      "Kale & Mushroom Pie": `${raw}/food/mushroom_kale_pie.png`,
      "Mushroom Jacket Potatoes": `${raw}/food/mushroom_jacket_potato.png`,
      Cornbread: `${raw}/food/corn_bread.png`,
      "Pirate Cake": `${raw}/food/cakes/pirate_cake.webp`,
      "Fish Flake": `${raw}/processedFoods/fish_flake.webp`,
      "Fish Stick": `${raw}/processedFoods/fish_stick.webp`,
      "Fish Oil": `${raw}/processedFoods/fish_oil.webp`,
      "Crab Stick": `${raw}/processedFoods/crab_stick.webp`,
      "Furikake Sprinkle": `${raw}/processedFoods/furikake_sprinkle.webp`,
      "Surimi Rice Bowl": `${raw}/processedFoods/surimi_rice_bowl.webp`,
      "Creamy Crab Bite": `${raw}/processedFoods/creamy_crab_bite.webp`,
      "Crimstone Infused Fish Oil": `${raw}/processedFoods/crimstone_infused_fish_oil.webp`,
      Saltbite: `${raw}/food/salt_snack.png`,
      "Fish n Chips": `${raw}/food/fish_and_chips.webp`,
      "Steamed Red Rice": `${raw}/food/red_rice.webp`,
      "Pizza Margherita": `${raw}/food/pizza_marguerita.webp`,
      "Honey Cheddar": `${raw}/food/honey_chedder.webp`,
      "Spiced Cheese": `${raw}/food/honey_chedder.webp`,
      "Spaghetti al Limone": `${raw}/food/spaghetti_al_limone2.webp`,
    };
    if (special[name]) add(special[name]);
    if (typeof craftingIcon === "function") {
      const cu = craftingIcon(name, true);
      if (Array.isArray(cu)) cu.forEach(add);
    }
    const slug = String(name || "").toLowerCase().replace(/'/g, "").replace(/[ -]+/g, "_");
    const cropSlug = slug === "broccoli" ? "brocolli" : slug;
    add(`${ga}/crops/${cropSlug}/crop.png`);
    add(`${ga}/tools/${slug}.png`);
    add(`${ga}/tools/${slug}.webp`);
    add(`${ga}/crustaceans/${slug}.webp`);
    add(`${ga}/resources/${slug}.webp`);
    add(`${ga}/resources/${slug}.png`);
    add(`${raw}/flowers/${slug}.webp`);
    add(`${raw}/flowers/${slug}.png`);
    add(`${raw}/fish/${slug}.png`);
    add(`${raw}/fish/${slug}.webp`);
    add(`${raw}/pickled_crops/${slug}.webp`);
    add(`${raw}/food/${slug}.webp`);
    add(`${raw}/food/${slug}.png`);
    add(`${raw}/processedFoods/${slug}.webp`);
    add(`${raw}/resources/${slug}.png`);
    add(`${raw}/resources/${slug}.webp`);
    return urls;
  }
  function deliveryFindCookCandidate(orders, game, cfg, now = Date.now()) {
    if (!cfg.autoCook) return null;
    if (cfg.profitOnly && (!cfg.prices || !Object.keys(cfg.prices).length)) return null;
    let queueFallback = null;
    const saltRequests = [];
    const seenSaltKey = new Set();
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game?.bumpkin?.skills?.Ager || 0))));
    const saltMult = ager ? ager + 1 : 1;
    const saltSlots = Math.max(1, Math.min(6, Number(game?.agingShed?.level) || 1));
    const saltAgingCap = typeof agingRackCap === "number" && agingRackCap > 0 ? Math.min(saltSlots, agingRackCap) : saltSlots;
    const saltDeferMap = typeof saltDeferUntil !== "undefined" ? saltDeferUntil : null;
    for (const { order, cat, econ } of deliverySortOrders(orders, game, cfg, now)) {
      if (!order || !order.id || order.completedAt || Number(order.readyAt || 0) > now) continue;
      const npc = String(order.from || "").toLowerCase();
      if (!cfg[cat] || cfg.disabledNpcs.has(npc)) continue;
      if (Number(order.reward?.sfl || 0) > 0 && game?.ban?.status === "investigating") continue;
      if (DELIVERY_REPUTATION_NPCS.has(npc) && !deliveryHasCropkeeper(game, now)) continue;
      if (cfg.profitOnly && cat !== "ticket" && econ.cost >= econ.rewardFlower) continue;
      if (cfg.profitOnly && cat === "ticket" && cfg.maxTicketCost > 0 && econ.costPerTicket > cfg.maxTicketCost) continue;
      const items = order.items || {};
      let guardrailBlocked = false;
      for (const [name, rawAmt] of Object.entries(items)) {
        const amount = Number(rawAmt || 0);
        if (!(amount > 0)) continue;
        if (name === "sfl" && !cfg.allowSflCost) { guardrailBlocked = true; break; }
        if (name === "coins" && amount > cfg.maxCoins) { guardrailBlocked = true; break; }
        if (name !== "sfl" && name !== "coins" && cfg.blacklist.has(name.toLowerCase())) { guardrailBlocked = true; break; }
      }
      if (guardrailBlocked) continue;
      for (const [name, rawAmt] of Object.entries(items)) {
        const amount = Number(rawAmt || 0);
        if (!(amount > 0)) continue;
        const owned = Number(game.inventory?.[name] || 0);
        if (owned >= amount) continue;
        const info = deliveryRecipeInfo(name);
        if (!info || info.kind === "fermentation" || (deliveryCookBlocked.get(name) || 0) > now) continue;
        // Count queued & ready copies in building / aging shed
        let queued = 0, readyCount = 0;
        if (info.kind === "aging" || info.kind === "spice") {
          const rack = info.kind === "aging" ? "aging" : "spice";
          const rackJobs = game.agingShed?.racks?.[rack] || [];
          const matching = rackJobs.filter(j => (rack === "aging" ? j.fish : j.recipe) === info.recipe);
          queued = matching.length;
          readyCount = matching.filter(j => Number.isFinite(Number(j.readyAt)) && Number(j.readyAt) <= now).length;
        } else if (typeof COOKING_BUILDINGS !== "undefined" && COOKING_BUILDINGS[info.kind]) {
          for (const b of (game.buildings?.[COOKING_BUILDINGS[info.kind]] || [])) {
            const jobs = typeof buildingJobs === "function" ? buildingJobs(b) : (Array.isArray(b?.crafting) ? b.crafting : []);
            const matching = jobs.filter(j => j.name === info.recipe);
            queued += matching.length;
            readyCount += matching.filter(j => Number.isFinite(Number(j.readyAt)) && Number(j.readyAt) <= now).length;
          }
        }
        // Prioritize collecting already-finished dishes/aged fish so disabled kitchens still harvest!
        if (readyCount > 0) return { order, item: name, kind: info.kind, recipe: info.recipe, collectOnly: true };
        if (owned + queued >= amount) continue;
        if (info.kind === "aging" || info.kind === "spice") {
          const rack = info.kind === "aging" ? "aging" : "spice";
          const hasShedEntry = Boolean(game.buildings && Object.prototype.hasOwnProperty.call(game.buildings, "Aging Shed"));
          const canStart = hasShedEntry && typeof saltCanStartJob === "function"
            ? saltCanStartJob(game, rack, info.recipe, saltAgingCap, now, saltDeferMap)
            : (() => {
              if (hasShedEntry) {
                const placed = (game.buildings["Aging Shed"] || []).some(b => b.coordinates && Number(b.readyAt) <= now);
                if (!placed) return false;
              }
              if (game.agingShed?.racks) {
                const rackJobs = game.agingShed.racks[rack];
                if (!Array.isArray(game.agingShed.racks.spice)) return false;
                const cap = rack === "aging" ? saltAgingCap : saltSlots;
                if ((rackJobs || []).length >= cap) return false;
              }
              if (typeof saltIsDeferred === "function" && saltIsDeferred(saltDeferMap, rack, info.recipe, now)) return false;
              return Object.entries(info.ingredients).every(([ing, qty]) => Number(game.inventory?.[ing] || 0) >= qty * saltMult);
            })();
          if (!canStart) continue;
          const rKey = `${rack}:${info.recipe}`;
          if (!seenSaltKey.has(rKey)) {
            seenSaltKey.add(rKey);
            saltRequests.push({ order, item: name, kind: info.kind, rack, recipe: info.recipe, needed: amount, collectOnly: false });
          }
          if (!queueFallback) {
            queueFallback = { order, item: name, kind: info.kind, recipe: info.recipe, needed: amount, collectOnly: false, requests: saltRequests };
          }
          continue;
        }
        if (queueFallback) continue;
        // Verify ingredients are available in inventory
        const hasIngredients = Object.entries(info.ingredients).every(([ing, qty]) => Number(game.inventory?.[ing] || 0) >= qty);
        if (!hasIngredients) continue;
        queueFallback = { order, item: name, kind: info.kind, recipe: info.recipe, collectOnly: false };
      }
    }
    return queueFallback;
  }
  function deliveryAttachImgFallback(img, urls, onExhausted) {
    let idx = 0;
    img.src = urls[0];
    img.addEventListener("error", () => {
      idx++;
      if (idx < urls.length) img.src = urls[idx];
      else if (typeof onExhausted === "function") onExhausted();
    });
  }
  function deliveryToggleNpc(npcName) {
    const npc = String(npcName || "").trim().toLowerCase();
    if (!npc || typeof deliveryDisabledNpcs === "undefined") return false;
    const wasDisabled = deliveryDisabledNpcs.has(npc);
    if (wasDisabled) deliveryDisabledNpcs.delete(npc);
    else deliveryDisabledNpcs.add(npc);
    if (typeof renderDeliveryNpcControls === "function") renderDeliveryNpcControls();
    if (typeof saveSettings === "function") saveSettings();
    deliveryRenderSig = "";
    nextDeliveryCheck = 0;
    if (renderDeliveryOrders._lastGame) renderDeliveryOrders(renderDeliveryOrders._lastGame, Date.now(), true);
    return wasDisabled;
  }
  function deliveryManualAction(mode, orderId) {
    if ((mode !== "deliver" && mode !== "skip") || !orderId) return false;
    const label = uiEl("delivery-status");
    if (deliveryTask) {
      if (label) label.textContent = "Delivery: đang xử lý đơn khác; chờ hoàn tất...";
      return false;
    }
    const dialogSnap = errorDialogSnapshot();
    if (dialogSnap.blocked || danger()) {
      if (label) label.textContent = "Delivery: game đang có hộp thoại chặn; chưa thể thao tác.";
      return false;
    }
    const nodes = fibers(reactRoot());
    const context = gameContext(nodes);
    const service = context?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context;
    const game = c?.state;
    if (!service || !game || c.visitorId !== undefined || !snapshot.matches?.("playing") || !game.bumpkin) {
      if (label) label.textContent = "Delivery: game chưa sẵn sàng để thao tác thủ công.";
      return false;
    }
    const now = Date.now();
    const orders = Array.isArray(game.delivery?.orders) ? game.delivery.orders : [];
    const order = orders.find(o => o.id === orderId);
    if (!order) {
      if (deliverySelectedOrderId === orderId) deliverySelectedOrderId = null;
      deliveryRenderSig = "";
      renderDeliveryOrders(game, now, true);
      return false;
    }
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (evt => service.send(evt));
    if (mode === "deliver") {
      const block = deliveryManualDeliverBlockReason(order, game, now);
      if (block) {
        if (label) label.textContent = `Delivery: không thể giao (${block}).`;
        return false;
      }
      deliveryTask = { mode: "deliver", id: order.id, npc: order.from, at: now, farmId: c.farmId, url: location.href, manual: true };
      if (label) label.textContent = `Delivery: đang giao thủ công cho ${order.from}...`;
      log(`Delivery: giao thủ công đơn ${order.from}...`, "info");
      dispatch({ type: "order.delivered", id: order.id, friendship: true });
    } else {
      if (!deliveryCanSkipOrder(order, now)) {
        if (label) label.textContent = "Delivery: đơn chưa đủ 24 giờ để bỏ qua.";
        return false;
      }
      deliveryTask = { mode: "skip", id: order.id, npc: order.from, reason: "Thủ công", at: now, farmId: c.farmId, url: location.href, manual: true };
      if (label) label.textContent = `Delivery: đang bỏ qua thủ công đơn ${order.from}...`;
      log(`Delivery: bỏ qua thủ công đơn ${order.from}...`, "info");
      dispatch({ type: "order.skipped", id: order.id });
    }
    if (typeof _snapTick === "number") _snapTick = -1;
    deliveryRenderSig = "";
    renderDeliveryOrders(game, now, true);
    if (typeof running !== "undefined" && !running) {
      if (deliveryManualPoll) { clearTimeout(deliveryManualPoll); deliveryManualPoll = null; }
      const pollManual = () => {
        deliveryManualPoll = null;
        if (!deliveryTask || !deliveryTask.manual) return;
        const task = deliveryTask;
        const pNodes = fibers(reactRoot());
        const pCtx = gameContext(pNodes);
        const pSvc = pCtx?.gameService;
        const pSnap = pSvc?.getSnapshot?.() ?? pSvc?.state;
        const pC = pSnap?.context;
        const pGame = pC?.state;
        if (!pSvc || !pGame || pC.visitorId !== undefined || pC.farmId !== task.farmId || location.href !== task.url) {
          deliveryTask = null;
          deliveryRenderSig = "";
          return;
        }
        const pOrders = Array.isArray(pGame.delivery?.orders) ? pGame.delivery.orders : [];
        const curOrder = pOrders.find(o => o.id === task.id);
        const confirmed = task.mode === "skip" ? !curOrder : (!curOrder || Boolean(curOrder.completedAt));
        if (confirmed) {
          log(task.mode === "skip"
            ? `Delivery: đã bỏ qua thủ công đơn ${task.npc}.`
            : `Delivery: đã giao thủ công đơn cho ${task.npc}.`, "success");
          deliveryTask = null;
          if (task.mode === "skip" && deliverySelectedOrderId === task.id) deliverySelectedOrderId = null;
          if (pC.actions?.length) {
            const pBridge = typeof gameBridge === "function" ? gameBridge(pNodes) : null;
            const pDispatch = pBridge?.dispatch ? (evt => pBridge.dispatch(evt)) : (evt => pSvc.send(evt));
            try { pDispatch({ type: "SAVE" }); } catch {}
          }
          deliveryRenderSig = "";
          renderDeliveryOrders(pGame, Date.now(), true);
          return;
        }
        if (Date.now() - task.at > 15000) {
          log(`Delivery: quá thời gian xác nhận thao tác thủ công (${task.npc}).`, "warn");
          deliveryTask = null;
          deliveryRenderSig = "";
          renderDeliveryOrders(pGame, Date.now(), true);
          return;
        }
        deliveryManualPoll = setTimeout(pollManual, 400);
      };
      deliveryManualPoll = setTimeout(pollManual, 400);
    }
    return true;
  }
  function renderDeliveryOrders(game, now = Date.now(), force = false) {
    const listEl = uiEl("delivery-orders-list");
    const detailEl = uiEl("delivery-detail-panel");
    const statusEl = uiEl("delivery-status");
    if (!listEl) return;
    renderDeliveryOrders._lastGame = game;
    if (!force && ((typeof document !== "undefined" && document.hidden) ||
      (typeof isMinimized !== "undefined" && isMinimized) || uiEl("delivery-settings")?.hidden)) return;
    if (!force && renderDeliveryOrders._lastRunAt && now - renderDeliveryOrders._lastRunAt < 1500) return;
    renderDeliveryOrders._lastRunAt = now;
    const cfg = deliveryConfig();
    if (cfg.profitOnly) refreshDeliveryPrices(false);
    const orders = Array.isArray(game?.delivery?.orders) ? game.delivery.orders : [];
    const filter = typeof deliveryFilter !== "undefined" ? deliveryFilter : "all";
    const chapterTicket = deliveryChapterTicketInfo(now);
    const rawIconBase = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
    const gaIconBase = "https://sunflower-land.com/game-assets";
    const confirmIconUrl = `${gaIconBase}/icons/confirm.png`;
    const heartIconUrl = `${rawIconBase}/icons/delivery_heart.webp`;
    const medalIconUrl = `${rawIconBase}/icons/red_medal_short.webp`;
    const flowerIconUrl = `${rawIconBase}/icons/flower_token.webp`;
    const coinsIconUrl = `${gaIconBase}/ui/coins.png`;
    const rows = deliverySortOrders(orders, game, cfg, now).map(({ order, cat, econ }) => {
      const reason = deliveryBlockedReason(order, game, cfg, now, econ);
      const completed = Boolean(order.completedAt);
      const state = completed ? "done" : reason ? "skip" : "ready";
      const items = Object.entries(order.items || {}).filter(([, v]) => Number(v || 0) > 0).map(([k, v]) => {
        const amt = Number(v);
        const have = k === "sfl" ? Number(game?.balance || 0) : k === "coins" ? Number(game?.coins || 0) : Number(game?.inventory?.[k] || 0);
        return { name: k, amount: amt, have, short: !completed && have < amt };
      });
      const hasItems = deliveryHasOrderItems(order, game);
      const manualBlock = deliveryManualDeliverBlockReason(order, game, now);
      const canSkip = deliveryCanSkipOrder(order, now);
      const rew = deliveryEffectiveReward(order, game, now, cfg.coinsPerFlower);
      const rewardAmountText = cat === "ticket"
        ? String(rew.tickets)
        : cat === "sfl"
          ? rew.rewardSfl.toFixed(2)
          : String(Math.round(rew.rewardCoins));
      const rewardIconUrl = cat === "ticket" ? chapterTicket.icon : cat === "sfl" ? flowerIconUrl : coinsIconUrl;
      const rewardLabel = cat === "ticket"
        ? `${rew.tickets} ${chapterTicket.name}`
        : cat === "sfl"
          ? `${rew.rewardSfl.toFixed(2)} FLOWER`
          : `${Math.round(rew.rewardCoins)} Coins`;
      const profitText = !cfg.prices ? ""
        : cat === "ticket"
          ? `${econ.costPerTicket.toFixed(2)}🌸/vé${econ.boosted ? "⚡" : ""}`
          : `${econ.profit >= 0 ? "+" : ""}${econ.profit.toFixed(2)}🌸${econ.boosted ? "⚡" : ""}`;
      const profitCls = cat === "ticket" ? "ticket" : econ.profit > 0 ? "pos" : "neg";
      return {
        id: order.id, order, npc: order.from || "?", cat, state, items, hasItems, manualBlock, canSkip,
        rewardAmountText, rewardIconUrl, rewardLabel, profitText, profitCls, econ, rew, completed, reason,
      };
    });
    if (deliverySelectedOrderId && !rows.some(r => r.id === deliverySelectedOrderId)) {
      deliverySelectedOrderId = null;
    }
    const readyCount = rows.filter(r => r.state === "ready").length;
    const doneCount = rows.filter(r => r.state === "done").length;
    const skipCount = rows.filter(r => r.state === "skip").length;
    const filtered = filter === "all" ? rows : rows.filter(r => r.state === filter);
    const disabledCount = typeof deliveryDisabledNpcs !== "undefined" ? deliveryDisabledNpcs.size : 0;
    const sig = `${enabled.delivery ? 1 : 0}|${filter}|${deliverySelectedOrderId || ""}|${deliveryTask ? deliveryTask.id : ""}|${disabledCount}|${chapterTicket.name}|${deliveryPrices.fetchedAt}|${rows.map(r => `${r.id}:${r.reason || "OK"}:${r.manualBlock || "OK"}:${r.canSkip ? 1 : 0}:${r.rewardAmountText}:${r.profitText}:${r.items.map(i => `${Math.floor(i.have)}/${i.short ? 1 : 0}`).join(",")}`).join("|")}`;
    if (sig === deliveryRenderSig) return;
    deliveryRenderSig = sig;
    const filterBar = uiEl("delivery-filter-bar");
    if (filterBar) {
      const counts = { all: rows.length, ready: readyCount, done: doneCount, skip: skipCount };
      const labels = { all: "Tất cả", ready: "Sẵn sàng", done: "Đã giao", skip: "Bị chặn" };
      for (const b of filterBar.querySelectorAll("button[data-filter]")) {
        const f = b.dataset.filter;
        b.textContent = `${labels[f]} (${counts[f] ?? 0})`;
      }
    }
    if (statusEl && !deliveryTask) {
      statusEl.textContent = !orders.length ? "Delivery: chưa đọc được bảng đơn."
        : `${enabled.delivery ? "Delivery đang bật" : "Delivery đang tắt"} · ${readyCount} sẵn sàng · ${doneCount}/${orders.length} đã giao.`;
    }
    if (detailEl) {
      const sel = deliverySelectedOrderId ? rows.find(r => r.id === deliverySelectedOrderId) : null;
      if (!sel) {
        detailEl.hidden = true;
        detailEl.replaceChildren();
      } else {
        detailEl.hidden = false;
        const head = document.createElement("div");
        head.className = "delivery-detail-head";
        const avatar = document.createElement("img");
        avatar.className = "delivery-detail-avatar";
        avatar.alt = sel.npc;
        avatar.loading = "lazy";
        deliveryAttachImgFallback(avatar, deliveryNpcAvatarUrls(sel.npc));
        const titleWrap = document.createElement("div");
        titleWrap.className = "delivery-detail-title";
        const npcNameEl = document.createElement("div");
        npcNameEl.className = "delivery-detail-npc";
        npcNameEl.textContent = sel.npc;
        const rewEl = document.createElement("div");
        rewEl.className = "delivery-detail-reward";
        const rewImg = document.createElement("img");
        rewImg.alt = "";
        rewImg.loading = "lazy";
        deliveryAttachImgFallback(rewImg, [sel.rewardIconUrl]);
        rewEl.append(document.createTextNode(`+${sel.rewardLabel}${sel.rew.boosted ? " ⚡" : ""}`), rewImg);
        titleWrap.append(npcNameEl, rewEl);
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "delivery-detail-close";
        closeBtn.dataset.uiOnly = "true";
        closeBtn.textContent = "×";
        closeBtn.title = "Đóng chi tiết";
        closeBtn.addEventListener("click", () => {
          deliverySelectedOrderId = null;
          deliveryRenderSig = "";
          renderDeliveryOrders(renderDeliveryOrders._lastGame || game, Date.now(), true);
        });
        head.append(avatar, titleWrap, closeBtn);

        const itemsWrap = document.createElement("div");
        itemsWrap.className = "delivery-detail-items";
        for (const item of sel.items) {
          const chip = document.createElement("span");
          chip.className = `delivery-detail-chip${item.short ? " short" : ""}`;
          const urls = deliveryItemIcons(item.name);
          if (urls.length) {
            const img = document.createElement("img");
            img.alt = "";
            img.loading = "lazy";
            deliveryAttachImgFallback(img, urls, () => img.remove());
            chip.append(img);
          }
          const haveText = item.name === "sfl" ? item.have.toFixed(2) : String(Math.floor(item.have));
          chip.append(document.createTextNode(`${item.name}: ${haveText}/${item.amount}`));
          itemsWrap.append(chip);
        }

        const metaRow = document.createElement("div");
        metaRow.className = "delivery-detail-meta";
        const econSpan = document.createElement("span");
        if (cfg.prices) {
          econSpan.textContent = sel.cat === "ticket"
            ? `Chi phí: ${sel.econ.cost.toFixed(2)}🌸 (${sel.econ.costPerTicket.toFixed(2)}🌸/vé)`
            : `Chi phí: ${sel.econ.cost.toFixed(2)}🌸 · Thưởng: ${sel.econ.rewardFlower.toFixed(2)}🌸 (${sel.profitText})`;
        } else {
          econSpan.textContent = "Chưa có giá P2P";
        }
        const statusPill = document.createElement("span");
        statusPill.className = `delivery-detail-status ${sel.state}`;
        statusPill.textContent = sel.completed ? "Đã giao" : sel.reason || "Sẵn sàng giao";
        metaRow.append(econSpan, statusPill);

        const actionsRow = document.createElement("div");
        actionsRow.className = "delivery-detail-actions";
        const deliverBtn = document.createElement("button");
        deliverBtn.type = "button";
        deliverBtn.dataset.uiOnly = "true";
        deliverBtn.className = sel.manualBlock ? "" : "primary";
        deliverBtn.textContent = deliveryTask?.id === sel.id && deliveryTask.mode === "deliver" ? "Đang giao..." : "Giao ngay";
        deliverBtn.disabled = Boolean(sel.manualBlock) || Boolean(deliveryTask);
        deliverBtn.title = sel.manualBlock || "Gửi giao đơn ngay lập tức";
        deliverBtn.addEventListener("click", () => deliveryManualAction("deliver", sel.id));

        const skipBtn = document.createElement("button");
        skipBtn.type = "button";
        skipBtn.dataset.uiOnly = "true";
        skipBtn.className = sel.canSkip ? "warn" : "";
        skipBtn.textContent = deliveryTask?.id === sel.id && deliveryTask.mode === "skip" ? "Đang skip..." : "Skip";
        skipBtn.disabled = !sel.canSkip || Boolean(deliveryTask);
        if (sel.completed) {
          skipBtn.title = "Đơn đã giao";
        } else if (!sel.canSkip) {
          const created = Number(sel.order?.createdAt || 0);
          const remMs = created > 0 ? Math.max(0, created + 86400000 - now) : 0;
          const remH = remMs > 0 ? Math.ceil(remMs / 3600000) : 24;
          skipBtn.title = `Chưa đủ 24 giờ để bỏ qua (còn ~${remH}g)`;
        } else {
          skipBtn.title = "Bỏ qua đơn hàng này";
        }
        skipBtn.addEventListener("click", () => deliveryManualAction("skip", sel.id));

        const npcKey = String(sel.npc || "").toLowerCase();
        const isNpcOff = typeof deliveryDisabledNpcs !== "undefined" && deliveryDisabledNpcs.has(npcKey);
        const npcBtn = document.createElement("button");
        npcBtn.type = "button";
        npcBtn.dataset.uiOnly = "true";
        npcBtn.className = isNpcOff ? "npc-off" : "";
        npcBtn.textContent = isNpcOff ? "Bật NPC" : "Tắt NPC";
        npcBtn.title = isNpcOff ? `Bật lại tự động giao cho ${sel.npc}` : `Tắt tự động giao cho ${sel.npc}`;
        npcBtn.addEventListener("click", () => deliveryToggleNpc(sel.npc));

        actionsRow.append(deliverBtn, skipBtn, npcBtn);
        detailEl.replaceChildren(head, itemsWrap, metaRow, actionsRow);
      }
    }
    const sections = [
      ["sfl", "delivery-sfl", "FLOWER", false],
      ["coins", "delivery-coins", "Coins", true],
      ["ticket", chapterTicket.panelKey, chapterTicket.name, true],
    ];
    const frag = [];
    for (const [catKey, iconKey, title, showMedal] of sections) {
      const list = filtered.filter(r => r.cat === catKey);
      if (!list.length) continue;
      const sec = document.createElement("div");
      sec.className = "delivery-section";
      const headRow = document.createElement("div");
      headRow.className = "delivery-section-row";
      const head = document.createElement("div");
      head.className = "delivery-section-head";
      if (typeof createPanelGameIcon === "function") {
        head.append(createPanelGameIcon(iconKey, title[0]));
      }
      head.append(document.createTextNode(`${title} (${list.length})`));
      headRow.append(head);
      if (showMedal) {
        const medal = document.createElement("img");
        medal.className = "delivery-section-medal";
        medal.alt = "";
        medal.loading = "lazy";
        deliveryAttachImgFallback(medal, [medalIconUrl], () => medal.remove());
        headRow.append(medal);
      }
      const grid = document.createElement("div");
      grid.className = "delivery-board-grid";
      for (const r of list) {
        const isSel = r.id === deliverySelectedOrderId;
        const card = document.createElement("div");
        card.className = `delivery-card ${r.state}${isSel ? " selected" : ""}`;
        card.dataset.orderId = r.id;
        card.title = `${r.npc} · ${r.rewardLabel}${r.reason ? ` · ${r.reason}` : r.completed ? " · Đã giao" : " · Sẵn sàng"}`;
        card.addEventListener("click", () => {
          deliverySelectedOrderId = deliverySelectedOrderId === r.id ? null : r.id;
          deliveryRenderSig = "";
          renderDeliveryOrders(renderDeliveryOrders._lastGame || game, Date.now(), true);
        });
        if (isSel) {
          for (const pos of ["tl", "tr", "bl", "br"]) {
            const cEl = document.createElement("span");
            cEl.className = `delivery-sel-corner ${pos}`;
            card.append(cEl);
          }
        }
        const top = document.createElement("div");
        top.className = "delivery-card-top";
        if (r.profitText) {
          const prof = document.createElement("span");
          prof.className = `delivery-profit ${r.profitCls}`;
          prof.textContent = r.profitText;
          top.append(prof);
        }
        if (!r.completed && r.hasItems) {
          const heart = document.createElement("img");
          heart.className = "delivery-card-heart";
          heart.alt = "";
          heart.loading = "lazy";
          heart.title = "Kho đã đủ vật phẩm";
          deliveryAttachImgFallback(heart, [heartIconUrl], () => heart.remove());
          top.append(heart);
        }
        const stage = document.createElement("div");
        stage.className = "delivery-card-stage";
        const avatar = document.createElement("img");
        avatar.className = "delivery-npc-avatar";
        avatar.alt = r.npc;
        avatar.loading = "lazy";
        deliveryAttachImgFallback(avatar, deliveryNpcAvatarUrls(r.npc));
        const itemsWrap = document.createElement("div");
        itemsWrap.className = "delivery-card-items";
        for (const item of r.items) {
          const chip = document.createElement("span");
          chip.className = `delivery-card-item${item.short ? " short" : ""}`;
          chip.title = `${item.amount} ${item.name} (có ${item.name === "sfl" ? item.have.toFixed(2) : Math.floor(item.have)})`;
          const urls = deliveryItemIcons(item.name);
          const qtySpan = document.createElement("span");
          qtySpan.className = "delivery-item-qty";
          qtySpan.textContent = `×${item.amount}`;
          if (urls.length) {
            const img = document.createElement("img");
            img.alt = "";
            img.loading = "lazy";
            deliveryAttachImgFallback(img, urls, () => {
              img.remove();
              chip.classList.add("text-only");
              qtySpan.className = "";
              qtySpan.textContent = `${item.amount} ${item.name}`;
            });
            chip.append(img, qtySpan);
          } else {
            chip.classList.add("text-only");
            qtySpan.className = "";
            qtySpan.textContent = `${item.amount} ${item.name}`;
            chip.append(qtySpan);
          }
          itemsWrap.append(chip);
        }
        stage.append(avatar, itemsWrap);
        const bar = document.createElement("div");
        bar.className = `delivery-card-bar ${r.state}`;
        if (r.completed) {
          const chk = document.createElement("img");
          chk.alt = "✓";
          chk.loading = "lazy";
          deliveryAttachImgFallback(chk, [confirmIconUrl], () => {
            chk.remove();
            bar.textContent = "✓";
          });
          bar.append(chk);
          bar.title = `Đã giao · ${r.rewardLabel}`;
        } else {
          const amtSpan = document.createElement("span");
          amtSpan.textContent = r.rewardAmountText;
          const rewImg = document.createElement("img");
          rewImg.alt = "";
          rewImg.loading = "lazy";
          deliveryAttachImgFallback(rewImg, [r.rewardIconUrl], () => rewImg.remove());
          bar.append(amtSpan, rewImg);
          bar.title = r.reason ? `${r.reason} · Thưởng ${r.rewardLabel}` : `Sẵn sàng · Thưởng ${r.rewardLabel}`;
        }
        card.append(top, stage, bar);
        grid.append(card);
      }
      sec.append(headRow, grid);
      frag.push(sec);
    }
    listEl.replaceChildren(...frag);
  }
  function tickDelivery(startGame = null, sharedNodes = null) {
    const label = uiEl("delivery-status");
    if (!deliveryTask) {
      if (!startGame || !enabled.delivery || activeKind || pending || preparedTarget || itemSelection ||
        saving || power || woodRow || cookingTask || flowerPlantTask || petTask || socialTask ||
        saltTask || craftingTask || giantFruitTask || axeRestockTask || seedBuyTask || henTask ||
        compostTask || honeyTask || saltNodeTask) return false;
      if (Date.now() < nextDeliveryCheck) return false;
    }
    const dialogSnap = errorDialogSnapshot();
    if (dialogSnap.blocked) {
      if (deliveryTask) deliveryTask.at = Date.now();
      return Boolean(deliveryTask);
    }
    const nodes = sharedNodes || fibers(reactRoot());
    const context = gameContext(nodes);
    const service = context?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context;
    const game = c?.state;
    if (!service || !game) return Boolean(deliveryTask);
    const now = Date.now();
    renderDeliveryOrders(game, now);
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (evt => service.send(evt));
    const orders = Array.isArray(game.delivery?.orders) ? game.delivery.orders : [];
    const cfg = deliveryConfig();

    const pickNextDeliver = curNow => deliverySortOrders(orders, game, cfg, curNow)
      .map(s => s.order)
      .find(o => !deliveryBlockedReason(o, game, cfg, curNow));
    const pickNextSkip = curNow => orders.find(o => Boolean(deliverySkipReason(o, game, cfg, curNow)));

    const sendDeliver = order => {
      deliveryTask = { mode: "deliver", id: order.id, npc: order.from, at: Date.now(), farmId: c.farmId, url: location.href };
      if (label) label.textContent = `Delivery: đang giao đơn cho ${order.from}...`;
      dispatch({ type: "order.delivered", id: order.id, friendship: true });
      if (typeof _snapTick === "number") _snapTick = -1;
      return true;
    };
    const sendSkip = (order, reason) => {
      deliveryTask = { mode: "skip", id: order.id, npc: order.from, reason, at: Date.now(), farmId: c.farmId, url: location.href };
      if (label) label.textContent = `Delivery: đang bỏ qua đơn ${order.from} (${reason})...`;
      dispatch({ type: "order.skipped", id: order.id });
      if (typeof _snapTick === "number") _snapTick = -1;
      return true;
    };

    if (deliveryTask) {
      const task = deliveryTask;
      if (Date.now() - task.at > 15000) {
        deliveryTask = null;
        if (task.manual && typeof running !== "undefined" && !running) {
          log(`Delivery: quá thời gian xác nhận thao tác thủ công (${task.npc}).`, "warn");
          return false;
        }
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log(`Delivery: quá thời gian xác nhận (${task.npc}); tự phục hồi sau 60s.`, "warn");
          nextDeliveryCheck = Date.now() + 60000;
          return false;
        }
        stop(`Delivery: chưa xác nhận ${task.mode === "skip" ? "bỏ qua" : "giao"} đơn cho ${task.npc}; đã dừng để tránh gửi lặp.`);
        return true;
      }
      if (c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
        deliveryTask = null;
        stop("Delivery: farm đã thay đổi; dừng thao tác.");
        return true;
      }
      const curOrder = orders.find(o => o.id === task.id);
      const confirmed = task.mode === "skip" ? !curOrder : (!curOrder || Boolean(curOrder.completedAt));
      if (!confirmed) return true;
      log(task.mode === "skip"
        ? `Delivery: đã bỏ qua đơn ${task.npc} (${task.reason}).`
        : `Delivery: đã giao đơn cho ${task.npc}.`, "success");
      deliveryTask = null;
      deliveryRenderSig = "";
      const afterNow = Date.now();
      renderDeliveryOrders(game, afterNow);
      if (enabled.delivery && c.visitorId === undefined && snapshot.matches?.("playing") && !danger()) {
        const nextOrder = pickNextDeliver(afterNow);
        if (nextOrder && sendDeliver(nextOrder)) return true;
        const nextSkip = pickNextSkip(afterNow);
        if (nextSkip && sendSkip(nextSkip, deliverySkipReason(nextSkip, game, cfg, afterNow))) return true;
      }
      if (c.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      nextDeliveryCheck = Date.now() + 10000;
      return true;
    }

    if (c.visitorId !== undefined || !snapshot.matches?.("playing") || danger() || !game.bumpkin) return false;
    const eligible = pickNextDeliver(now);
    if (eligible) return sendDeliver(eligible);
    const skippable = pickNextSkip(now);
    if (skippable) return sendSkip(skippable, deliverySkipReason(skippable, game, cfg, now));
    const cookCand = deliveryFindCookCandidate(orders, game, cfg, now);
    if (cookCand) {
      if ((cookCand.kind === "aging" || cookCand.kind === "spice") && typeof tickSalt === "function") {
        deliverySaltRequest = {
          rack: cookCand.kind,
          recipe: cookCand.recipe,
          item: cookCand.item,
          needed: cookCand.needed || 0,
          collectOnly: Boolean(cookCand.collectOnly),
          requests: Array.isArray(cookCand.requests) && cookCand.requests.length ? cookCand.requests : undefined,
        };
        if (cookCand.collectOnly && typeof nextSaltCheck === "number") nextSaltCheck = 0;
        if (tickSalt(game, nodes)) {
          if (label) label.textContent = cookCand.collectOnly
            ? `Delivery: đang thu ${cookCand.item} từ Aging Shed...`
            : `Delivery: thiếu ${cookCand.item}; đang gửi Aging Shed...`;
          return true;
        }
        deliverySaltRequest = null;
      } else if (typeof tickCooking === "function" && typeof COOKING_BUILDINGS !== "undefined" && COOKING_BUILDINGS[cookCand.kind]) {
        const building = (game.buildings?.[COOKING_BUILDINGS[cookCand.kind]] || []).find(b => b.coordinates && (b.readyAt || 0) <= now);
        const canQueue = building && (cookCand.collectOnly || typeof cookingHasReady !== "function" || cookingHasReady(building, nodes) ||
          typeof cookingQueueFull !== "function" || !cookingQueueFull(game, building, nodes, now, cookCand.kind));
        if (cookCand.collectOnly && typeof cookingNextCheck !== "undefined") cookingNextCheck.set(cookCand.kind, 0);
        if (canQueue && (typeof cookingNextCheck === "undefined" || now >= (cookingNextCheck.get(cookCand.kind) || 0))) {
          deliveryCookRequest = { kind: cookCand.kind, food: cookCand.recipe, item: cookCand.item, collectOnly: Boolean(cookCand.collectOnly) };
          if (tickCooking(game, cookCand.kind, nodes)) {
            if (label) label.textContent = cookCand.collectOnly
              ? `Delivery: đang thu ${cookCand.item} từ ${COOKING_BUILDINGS[cookCand.kind]}...`
              : `Delivery: thiếu ${cookCand.item}; đang gửi ${COOKING_BUILDINGS[cookCand.kind]}...`;
            return true;
          }
          deliveryCookRequest = null;
        }
      }
    }
    nextDeliveryCheck = now + 10000;
    return false;
  }

