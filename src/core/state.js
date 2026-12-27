  const CAPTCHA_SELECTOR = 'iframe[src*="captcha"],iframe[src*="challenges.cloudflare.com"],.h-captcha,.g-recaptcha,[data-testid*="captcha"]';
  let autoStartTimer = 0, autoStartPending = false;
  let petWakePending = null;
  let nextPetWakeCheck = 0;
  const PET_NAP_MS = 2 * 60 * 60 * 1000;
  const isMining = kind => kind === "wood" || kind === "stone" || kind === "fruitStump";

  const enabled = { wood: true, stone: false, crop: false, fruit: true, flower: true, hen: false, pet: false, honey: true, compost: true, salt: false, crafting: false, delivery: false, saltNode: false, firepit: false, kitchen: false, bakery: false, deli: false, smoothie: false, fishmarket: false };
  let running = false, timer = 0, lastClick = 0, pending = null;
  const failures = new Map();
  let initialURL = location.href;
  const kinds = Object.keys(enabled);
  let power = null, nextPowerCheck = 0;
  let autoCloseBeforePower = null;
  let saving = null;
  const DIALOG_WAIT = "Có hộp thoại hoặc CAPTCHA; hãy xử lý thủ công.";
  let dialogWaitAt = null;
  let itemSelection = null;
  let preparedTarget = null;
  let idleScans = 0;
  let woodRow = null;
  let lastWoodChopAt = null;
  let activeKind = null, activeKindEmptySince = null;
  let sessionBreak = { runStartedAt: 0, breakUntil: 0 };
  let captchaConsecutiveFails = 0;
  const taskKind = candidate => candidate.kind === "fruitStump" ? "fruit" : candidate.kind;
  const CROP_SEASONS = {
    spring: ["Sunflower", "Rhubarb", "Carrot", "Cabbage", "Soybean", "Corn", "Wheat", "Kale", "Barley"],
    summer: ["Sunflower", "Potato", "Zucchini", "Pepper", "Beetroot", "Cauliflower", "Eggplant", "Radish", "Wheat"],
    autumn: ["Potato", "Pumpkin", "Carrot", "Yam", "Broccoli", "Soybean", "Wheat", "Barley", "Artichoke"],
    winter: ["Potato", "Cabbage", "Beetroot", "Cauliflower", "Parsnip", "Onion", "Turnip", "Wheat", "Kale"],
  };
  const FRUIT_SEASONS = {
    spring: ["Tomato Seed", "Blueberry Seed", "Orange Seed"],
    summer: ["Lemon Seed", "Orange Seed", "Banana Plant"],
    autumn: ["Tomato Seed", "Apple Seed", "Banana Plant"],
    winter: ["Lemon Seed", "Blueberry Seed", "Apple Seed"],
  };
  function seasonalFruitSeeds(game) {
    const seeds = FRUIT_SEASONS[game.season?.season];
    if (!seeds) return [];
    // Full Moon berries can be planted in every season; show owned event seeds.
    return [...seeds, ...["Celestine Seed", "Lunara Seed", "Duskberry Seed"]
      .filter(seed => Number(game.inventory?.[seed] ?? 0) >= 1)];
  }
  function seasonalCropSeeds(season, game = null) {
    const crops = CROP_SEASONS[season];
    if (!crops) return [];
    const base = crops.map(name => `${name} Seed`);
    const ownedEvent = ["Saltwort Seed", "Crystal Leaf Seed"]
      .filter(seed => Number(game?.inventory?.[seed] ?? 0) >= 1);
    return [...base, ...ownedEvent];
  }

  const _uiCache = new Map();
  function uiEl(id) { let el = _uiCache.get(id); if (!el) { el = ui.getElementById(id); if (el) _uiCache.set(id, el); } return el; }
  function log(message, level = "info") {
    const colors = { info: "#38bdf8", success: "#22c55e", warn: "#f59e0b", error: "#ef4444" };
    console.log(`%c[AutoBot] ${message}`, `color:${colors[level]};font-weight:bold`);
    if (status) status.textContent = message;
    const runState = uiEl("run-state");
    if (runState) {
      runState.textContent = running ? (dialogWaitAt !== null ? "Chờ hộp thoại" : "Đang chạy") : autoStartPending ? "Đang chờ" : "Đang tắt";
      runState.style.color = running ? "#4ade80" : "#94a3b8";
      uiEl("start").disabled = running;
    }
    const miniBtn = uiEl("mini-toggle-btn");
    if (miniBtn && !miniBtn.classList.contains("is-confirming")) {
      const active = running || autoStartPending;
      miniBtn.textContent = active ? "■" : "▶";
      miniBtn.classList.toggle("is-running", active);
      miniBtn.title = active ? "Tắt Auto Farmer (bấm 2 lần)" : "Bật Auto Farmer";
      miniBtn.setAttribute("aria-label", miniBtn.title);
    }
  }

