  function powerDialog() {
    const dialogs = [...document.querySelectorAll('[role="dialog"],[aria-modal="true"],.modal.show')]
      .filter(el => visible(el) && /Power Skills/.test(el.textContent || ""));
    if (dialogs.length === 1) return dialogs[0];
    // The game sometimes builds its pixel-art popup with ordinary divs.
    const titles = [...document.querySelectorAll("div,span,h1,h2,h3,h4,p")].filter(el =>
      visible(el) && /^(?:⚡\s*)?Power Skills$/.test(el.textContent?.trim() || "") &&
      ![...el.children].some(child => /^(?:⚡\s*)?Power Skills$/.test(child.textContent?.trim() || "")));
    for (const title of titles) {
      for (let node = title.parentElement; node && node !== document.body; node = node.parentElement) {
        const rect = node.getBoundingClientRect();
        if (rect.width >= 340 && rect.height >= 180 &&
          /\bUse\b/.test(node.textContent || "") &&
          SUPPORTED_POWER_SKILLS.some(name => (node.textContent || "").includes(name))) return node;
      }
    }
    return null;
  }

  function powerButton(dialog, text) {
    // React can split a label across nodes; CSS can change its displayed case.
    const normalize = value => (value || "").normalize("NFKC")
      .replace(/[\s\u200B-\u200D\uFEFF]+/g, "").toLowerCase();
    const target = normalize(text);
    const matches = el => normalize(el.textContent) === target;
    const available = el => visible(el) &&
      !el.closest('[disabled],[aria-disabled="true"],[inert]');
    const button = [...dialog.querySelectorAll('button,[role="button"]')].find(el =>
      available(el) && matches(el));
    if (button) return button;
    // The game's button may be a clickable div around a text label.
    return [...dialog.querySelectorAll("span,div,p,a")]
      .filter(el => matches(el) && available(el) &&
        ![...el.children].some(matches))
      .map(el => {
        const clickable = clickableElement(el);
        return clickable && dialog.contains(clickable) ? clickable : el;
      }).find(available);
  }

  function powerAlertVisible(icon, opener) {
    // Only open Power Skills when the orange ! badge is present.
    const a = icon.getBoundingClientRect(), b = opener.getBoundingClientRect();
    const r = b.width > a.width ? b : a;
    let scope = opener;
    for (let node = opener.parentElement, depth = 0; node && depth < 3; node = node.parentElement, depth++) {
      const x = node.getBoundingClientRect();
      if (x.width > 300 || x.height > 400) break;
      scope = node;
    }
    const nearBadge = el => {
      if (el === icon || el === opener || el.contains(icon) || !visible(el)) return false;
      const x = el.getBoundingClientRect();
      if (x.width < 4 || x.height < 8 || x.width > 24 || x.height > 35) return false;
      return x.left >= r.right - 13 && x.left <= r.right + 18 &&
        x.top >= r.top - 19 && x.top <= r.top + r.height * 0.32;
    };
    const isBadge = el => {
      if (!nearBadge(el)) return false;
      const label = [el.getAttribute("alt"), el.getAttribute("title"),
        el.getAttribute("aria-label"), el.getAttribute("src"),
        el.getAttribute("class")].filter(Boolean).join(" ");
      if (/exclamation|alert|notification|warning|badge|attention|indicator/i.test(label)) return true;
      if (!el.children.length && el.textContent?.trim() === "!") return true;
      const box = el.getBoundingClientRect();
      const image = getComputedStyle(el).backgroundImage;
      if (/exclamation|alert|notification|warning|badge/i.test(image)) return true;
      // Match the thin pixel-art sprite in the supplied screenshot, including
      // sprites rendered as CSS backgrounds instead of <img> elements.
      return box.width >= 6 && box.width <= 16 && box.height >= 12 && box.height <= 29 &&
        box.left >= r.right - 9 && box.top <= r.top + r.height * 0.23 &&
        (el.matches("img,svg") || image !== "none");
    };
    if ([...scope.querySelectorAll("img,svg,span,div,[aria-label],[title]")].some(isBadge)) return true;
    // Some game themes draw the indicator using ::before/::after.
    for (const node of [opener, opener.parentElement]) {
      if (!node) continue;
      for (const pseudo of ["::before", "::after"]) {
        const css = getComputedStyle(node, pseudo);
        if (/^['"]!['"]$/.test(css.content) ||
          /exclamation|alert|notification|warning|badge/i.test(`${css.content} ${css.backgroundImage}`)) return true;
      }
    }
    return false;
  }

  function powerOpener() {
    const isBottomLeft = el => {
      const r = el.getBoundingClientRect();
      return visible(el) && r.left < innerWidth * 0.18 && r.top > innerHeight * 0.48;
    };
    const namedImages = [...document.querySelectorAll("img")].filter(el =>
      /(?:lightning|power[-_ ]?skills?|skill[-_ ]?power|bolt)/i.test(
        [el.currentSrc, el.getAttribute("src"), el.alt, el.title].filter(Boolean).join(" ")) &&
      isBottomLeft(el));
    const namedButtons = [...new Set(namedImages.map(clickableElement)
      .filter(el => el && isBottomLeft(el) && hitPoint(el)))];
    if (namedButtons.length === 1) {
      const icon = namedImages.filter(el => clickableElement(el) === namedButtons[0])
        .sort((a, b) => {
          const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
          return y.width * y.height - x.width * x.height;
        })[0];
      return { icon, opener: namedButtons[0] };
    }
    if (namedButtons.length > 1) return null;

    // The left sidebar in the screenshot contains exactly four round buttons:
    // chat, Power Skills, fruit, world. The second is ⚡. This fallback is used
    // only when the icon image has no descriptive filename or alt text.
    const buttons = [...new Set([...document.querySelectorAll("img")]
      .filter(isBottomLeft).map(clickableElement).filter(el => {
        if (!el || !isBottomLeft(el) || !hitPoint(el)) return false;
        const r = el.getBoundingClientRect();
        return r.left < 90 && r.width >= 32 && r.width <= 80 &&
          r.height >= 32 && r.height <= 80;
      }))].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    if (buttons.length === 4) return { icon: buttons[1], opener: buttons[1] };
    // Fallback when new widgets (e.g. Year in Review) shift left-bar count: locate PowerSkillsButton via React fiber.
    for (const f of fibers(reactRoot())) {
      if (!/PowerSkillsButton/i.test(f.type?.displayName || f.type?.name || "")) continue;
      let stack = f.child ? [f.child] : [], seen = 0;
      while (stack.length && seen++ < 60) {
        const cur = stack.pop();
        const el = cur.stateNode;
        if (el instanceof HTMLElement && isBottomLeft(el) && hitPoint(el) &&
          (typeof cur.memoizedProps?.onClick === "function" || el.matches('button,[role="button"]'))) {
          const icon = el.querySelector("img") || el;
          return { icon, opener: el };
        }
        if (cur.sibling) stack.push(cur.sibling);
        if (cur.child) stack.push(cur.child);
      }
    }
    return null;
  }

  function powerCardState(dialog, skillName, sharedNodes = null) {
    // SkillBox is keyed by the skill name and exposes isSelected; neither
    // depends on viewport size, image filenames or card order.
    for (const f of (sharedNodes || fibers(reactRoot()))) {
      const p = f.memoizedProps;
      if (f.key !== skillName || typeof p?.isSelected !== "boolean" ||
        typeof p.onClick !== "function" || p.disabled || p.locked) continue;
      const stack = f.child ? [f.child] : [];
      while (stack.length) {
        const child = stack.pop();
        const el = child.stateNode;
        if (el instanceof HTMLElement && child.memoizedProps?.onClick === p.onClick &&
          dialog.contains(el) && visible(el)) return { el, selected: p.isSelected };
        if (child.sibling) stack.push(child.sibling);
        if (child.child) stack.push(child.child);
      }
    }
    return null;
  }

  function powerCard(dialog, skillName, sharedNodes = null) {
    const card = powerCardState(dialog, skillName, sharedNodes);
    if (card) return card.el;
    const slug = skillName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const images = [...dialog.querySelectorAll("img")];
    const icon = images.find(el => {
      const label = [el.currentSrc, el.getAttribute("src"), el.getAttribute("alt"),
        el.getAttribute("title")].filter(Boolean).join(" ").toLowerCase().replace(/[^a-z0-9]/g, "");
      return label.includes(slug) && clickableElement(el);
    });
    if (icon) return clickableElement(icon);

    return null;
  }

  function selectedPowerSkill(dialog, skillName, sharedNodes = null) {
    const card = powerCardState(dialog, skillName, sharedNodes);
    if (card) return card.selected;
    return [...dialog.querySelectorAll("span,p,h1,h2,h3,h4,strong")].some(el =>
      visible(el) && el.textContent?.trim() === skillName && !clickableElement(el));
  }

  function powerCloseButton(dialog) {
    const r = dialog.getBoundingClientRect();
    const close = [...dialog.querySelectorAll("img,button,[role='button']")].find(el => {
      if (!visible(el)) return false;
      const b = el.getBoundingClientRect();
      const label = [el.getAttribute("src"), el.getAttribute("alt"),
        el.getAttribute("aria-label"), el.getAttribute("title"), el.textContent].filter(Boolean).join(" ");
      return b.left >= r.right - 95 && b.top <= r.top + 75 &&
        (/\bclose\b|\bcross\b|\bexit\b/i.test(label) || label.trim() === "×" || label.trim() === "X");
    });
    return clickableElement(close) || clickableElement([...dialog.querySelectorAll('img[alt="back"]')].find(visible));
  }

  function powerClick(el, action) {
    if (!el || !visible(el)) return false;
    return click({ el, key: "Power Skills", action });
  }

  function allTreesChopped(game, recoveringTrees) {
    const stats = treeBlitzRecoveryStats(game, recoveringTrees);
    return stats.count > 0 && stats.allRecovering && stats.avgRatio >= 0.75;
  }

  function placedEntries(table) {
    const entries = Object.entries(table || {});
    const hasCoords = entries.some(([, item]) => item && (Number.isFinite(item.x) || Number.isFinite(item.y)));
    return hasCoords ? entries.filter(([, item]) => Number.isFinite(item?.x) && Number.isFinite(item?.y)) : entries;
  }

  function treeRecoveryFullSeconds(tree, game) {
    const choppedAt = Number(tree?.wood?.choppedAt || 0);
    if (Number.isFinite(tree?.wood?.baseDurationMs) && choppedAt > 0) {
      if (typeof phaserTreeReadyAt === "function") {
        return Math.max(1, (phaserTreeReadyAt(tree, game) - choppedAt) / 1000);
      }
      if (typeof collectBoostWindows === "function" && typeof computeReadyAt === "function") {
        const w = collectBoostWindows(game, {
          "Super Totem": 2, "Time Warp Totem": 2, "Timber Hourglass": 1.35, "Badger Shrine": 1.35,
        });
        return Math.max(1, (computeReadyAt(choppedAt, Number(tree.wood.baseDurationMs), w) - choppedAt) / 1000);
      }
      return Math.max(1, Number(tree.wood.baseDurationMs) / 1000);
    }
    let totalSec = 7200;
    const hasBeaver = ["Apprentice Beaver", "Foreman Beaver"].some(name =>
      typeof hasBuiltCollectible === "function"
        ? hasBuiltCollectible(game, name)
        : [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
            .filter(Boolean).some(s => Array.isArray(s?.[name]) && s[name].some(item =>
              Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
                Number(item.readyAt ?? 0) <= Date.now() && !item.used)))
    );
    if (hasBeaver) totalSec *= 0.5;
    const tcVal = game?.bumpkin?.skills?.["Tree Charge"];
    if (tcVal) {
      const lvl = Math.max(1, Math.min(3, Number(tcVal) || 1));
      totalSec *= [0.9, 0.8, 0.7][Math.floor(lvl) - 1];
    }
    if (choppedAt > 0 && typeof collectBoostWindows === "function" && typeof computeReadyAt === "function") {
      const w = collectBoostWindows(game, {
        "Super Totem": 2, "Time Warp Totem": 2, "Timber Hourglass": 1.35, "Badger Shrine": 1.35,
      });
      return Math.max(1, (computeReadyAt(choppedAt, totalSec * 1000, w) - choppedAt) / 1000);
    }
    return totalSec;
  }

  function treeBlitzRecoveryStats(game, recoveringTrees) {
    const entries = placedEntries(game.trees);
    if (!entries.length) return { count: 0, allRecovering: false, avgRatio: 0 };
    let allRecovering = true, weightedRatio = 0, totalWeight = 0;
    for (const [id, tree] of entries) {
      const weight = Math.max(1, Number(tree?.multiplier) || 1);
      totalWeight += weight;
      const seconds = recoveringTrees.get(id);
      if (!Number.isFinite(seconds) || seconds <= 0) {
        allRecovering = false;
        continue;
      }
      const fullSec = treeRecoveryFullSeconds(tree, game);
      const ratio = fullSec > 0 ? Math.min(1, Math.max(0, seconds / fullSec)) : 0;
      weightedRatio += ratio * weight;
    }
    return {
      count: entries.length,
      allRecovering,
      avgRatio: totalWeight > 0 ? weightedRatio / totalWeight : 0,
    };
  }

  function powerReadyAt(game, name) {
    const cooldowns = {
      "Instant Growth": [72, 60, 48],
      "Tree Blitz": [24, 18, 12],
      "Salt Surge": [72, 60, 48],
      "Barnyard Rouse": [120, 96, 84],
      "Petal Blessed": [96, 84, 72],
      "Instant Gratification": [96, 84, 72],
      "Greenhouse Guru": [96, 84, 72],
      "Grease Lightning": [96, 84, 72],
    };
    const ranks = cooldowns[name] || [72, 60, 48];
    const level = Math.max(1, Math.min(3, Number(game.bumpkin?.skills?.[name]) || 1));
    const equipped = new Set([
      ...Object.values(game.bumpkin?.equipped || {}),
      ...Object.values(game.farmHands?.bumpkins || {}).flatMap(hand => Object.values(hand.equipped || {})),
    ]);
    let cooldown = ranks[Math.floor(level) - 1] * 60 * 60 * 1000;
    if (equipped.has("Luna's Crescent")) cooldown *= 0.5;
    if (equipped.has("Ascension Staff")) cooldown *= 0.9;
    return Number(game.bumpkin?.previousPowerUseAt?.[name] || 0) + cooldown;
  }

  function tickPower(game, candidates, recoveringTrees, sharedNodes = null) {
    const isSelectedSkill = name => powerSkillSelections[name] !== undefined
      ? Boolean(powerSkillSelections[name])
      : (name === "Instant Growth" || name === "Tree Blitz");
    const placedOf = table => {
      if (typeof placedEntries === "function") return placedEntries(table);
      const entries = Object.entries(table || {});
      const hasCoords = entries.some(([, item]) => item && (Number.isFinite(item.x) || Number.isFinite(item.y)));
      return hasCoords ? entries.filter(([, item]) => Number.isFinite(item?.x) && Number.isFinite(item?.y)) : entries;
    };
    const checkSkill = (name, now) => {
      switch (name) {
        case "Tree Blitz": {
          const hasReadyTree = [...candidates.values()].some(c => c.kind === "wood");
          const ok = enabled.wood && !saving && !hasReadyTree && allTreesChopped(game, recoveringTrees);
          if (ok) return { ok: true, reason: "" };
          const stats = typeof treeBlitzRecoveryStats === "function"
            ? treeBlitzRecoveryStats(game, recoveringTrees) : null;
          const pct = stats && stats.count > 0 ? Math.round(stats.avgRatio * 100) : null;
          if (!enabled.wood || saving || hasReadyTree || !stats || !stats.allRecovering) {
            return {
              ok: false,
              reason: pct !== null
                ? `Tree Blitz chờ chặt/lưu hết cây (TB hồi ${pct}%/75%).`
                : "Tree Blitz chờ chặt/lưu hết cây (TB hồi ≥ 75%).",
            };
          }
          return { ok: false, reason: `Tree Blitz chờ TB hồi đạt 75% (hiện tại ${pct}%/75%).` };
        }
        case "Instant Growth": {
          if (enabled.crop && [...candidates.values()].some(c => c.kind === "crop" && ["thu hoạch", "trồng"].includes(c.action))) {
            return { ok: false, reason: "Instant Growth chờ thu hoạch & trồng xong hết ô crop." };
          }
          if (!game.crops || typeof game.crops !== "object") return { ok: true, reason: "" };
          const plots = placedOf(game.crops);
          const hasGrowing = plots.some(([, p]) => p?.crop && (typeof phaserCropReady === "function" ? !phaserCropReady(p, game, now) : true));
          return { ok: hasGrowing, reason: hasGrowing ? "" : "Instant Growth chờ có cây hoa màu đang lớn." };
        }
        case "Salt Surge": {
          const nodes = Object.values(game.saltFarm?.nodes || game.saltNodes || {});
          if (!nodes.length) return { ok: false, reason: "Salt Surge: chưa mở khóa Salt Farm." };
          const isNodeReady = n => typeof saltNodeReady === "function"
            ? saltNodeReady(n, now)
            : (Number(n?.salt?.storedCharges || 0) > 0 || (Number.isFinite(Number(n?.salt?.nextChargeAt)) && Number(n.salt.nextChargeAt) <= now));
          const hasIdol = typeof hasBuiltCollectible === "function"
            ? hasBuiltCollectible(game, "Ascended Idol", now)
            : [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
                .filter(Boolean).some(s => Array.isArray(s?.["Ascended Idol"]) && s["Ascended Idol"].some(item =>
                  Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
                    Number(item.readyAt ?? 0) <= now && !item.used)));
          const saltNodeOn = Boolean((typeof enabled !== "undefined" && enabled.saltNode) || (typeof uiEl === "function" && uiEl("auto-salt-node")?.checked));
          const autoRake = saltNodeOn && (hasIdol || Number(game.inventory?.["Salt Rake"] || 0) >= 1);
          if (autoRake && nodes.some(isNodeReady)) {
            return { ok: false, reason: "Salt Surge chờ cào hết charge muối sẵn sàng." };
          }
          const lvl = Number(game.sculptures?.["Salt Sculpture"]?.level || 0);
          const maxCharges = 3 + (lvl >= 3 ? 1 : 0) + (lvl >= 6 ? 1 : 0);
          const needsCharge = nodes.some(n => {
            const stored = Number(n?.salt?.storedCharges || 0);
            const extra = Number.isFinite(Number(n?.salt?.nextChargeAt)) && Number(n.salt.nextChargeAt) <= now ? 1 : 0;
            return stored + extra < maxCharges;
          });
          return { ok: needsCharge, reason: needsCharge ? "" : "Salt Surge: tất cả mỏ muối đã đầy charge." };
        }
        case "Barnyard Rouse": {
          const animals = [
            ...Object.values(game.henHouse?.animals || {}),
            ...Object.values(game.barn?.animals || {}),
          ];
          if (!animals.length) return { ok: false, reason: "Barnyard Rouse: chưa có thú trong chuồng." };
          const awakeOf = a => typeof henAwakeAt === "function" ? henAwakeAt(a, game) : Number(a?.awakeAt || 0);
          if (!animals.some(a => awakeOf(a) >= now)) {
            return { ok: false, reason: "Barnyard Rouse: chưa có thú nào đang ngủ." };
          }
          const henAnimals = Object.values(game.henHouse?.animals || {});
          const autoHen = Boolean((typeof enabled !== "undefined" && enabled.hen) || (typeof uiEl === "function" && uiEl("auto-hen")?.checked));
          if (autoHen && henAnimals.some(a => awakeOf(a) < now && a.state !== "sick")) {
            return { ok: false, reason: "Barnyard Rouse chờ chăm xong thú đang thức." };
          }
          return { ok: true, reason: "" };
        }
        case "Petal Blessed": {
          const beds = placedOf(game.flowers?.flowerBeds);
          if (!beds.length) return { ok: false, reason: "Petal Blessed: chưa đặt luống hoa." };
          const fWindows = typeof collectBoostWindows === "function" ? collectBoostWindows(
            game,
            { "Blossom Hourglass": 1.35, "Moth Shrine": 1.35 },
            typeof weatherFloodWindows === "function" ? weatherFloodWindows(game) : []
          ) : [];
          const isFlowerReady = fl => {
            if (!fl) return false;
            if (fl.baseDurationMs === 0) return true;
            const seed = typeof FLOWER_RECIPES === "object" ? FLOWER_RECIPES[fl.name]?.seed : null;
            const days = typeof FLOWER_GROW_DAYS === "object" && seed ? (FLOWER_GROW_DAYS[seed] || 1) : 1;
            const baseMs = Number.isFinite(fl.baseDurationMs) ? fl.baseDurationMs : days * 86400 * 1000;
            const readyAt = typeof computeReadyAt === "function"
              ? computeReadyAt(Number(fl.plantedAt || 0), baseMs, fWindows)
              : Number(fl.plantedAt || 0) + baseMs;
            return now > readyAt;
          };
          const flowerOn = Boolean((typeof enabled !== "undefined" && enabled.flower) || (typeof uiEl === "function" && uiEl("auto-flower")?.checked));
          const autoFlower = flowerOn && typeof uiEl === "function" && Boolean(uiEl("auto-plant-flower")?.checked || uiEl("auto-harvest-flower")?.checked);
          if (autoFlower && beds.some(([, b]) => !b?.flower || isFlowerReady(b.flower))) {
            return { ok: false, reason: "Petal Blessed chờ thu & trồng kín luống hoa." };
          }
          const hasGrowing = beds.some(([, b]) => b?.flower && !isFlowerReady(b.flower));
          return { ok: hasGrowing, reason: hasGrowing ? "" : "Petal Blessed: chưa có hoa đang mọc." };
        }
        case "Instant Gratification": {
          const bNames = typeof COOKING_BUILDINGS === "object"
            ? Object.values(COOKING_BUILDINGS)
            : ["Fire Pit", "Kitchen", "Bakery", "Deli", "Smoothie Shack", "Fish Market"];
          const cooking = bNames.some(bn => {
            const b = game.buildings?.[bn]?.[0];
            return Boolean(b?.coordinates) && Array.isArray(b.crafting) &&
              b.crafting.some(item => Number(item?.readyAt || 0) > now);
          });
          return { ok: cooking, reason: cooking ? "" : "Instant Gratification: chưa có nhà bếp nào đang nấu." };
        }
        case "Greenhouse Guru": {
          const pots = Object.values(game.greenhouse?.pots || {});
          const ghGrowMs = { Rice: 32 * 3600000, Olive: 44 * 3600000, Grape: 12 * 3600000 };
          const growing = pots.some(pot => {
            const pl = pot?.plant;
            if (!pl || pl.baseDurationMs === 0) return false;
            const baseMs = Number.isFinite(pl.baseDurationMs) ? pl.baseDurationMs : (ghGrowMs[pl.name] || 12 * 3600000);
            if (typeof collectBoostWindows === "function" && typeof computeReadyAt === "function") {
              const speedMap = {
                "Super Totem": 2, "Time Warp Totem": 2, "Tortoise Shrine": 1.5,
                ...(pl.name === "Grape" ? { "Orchard Hourglass": 1.35 } : { "Harvest Hourglass": 1.35 }),
              };
              const extra = pot?.fertiliser?.name === "Greenhouse Glow" && Number.isFinite(pot.fertiliser.fertilisedAt)
                ? [{ from: pot.fertiliser.fertilisedAt, to: Number.MAX_SAFE_INTEGER, speed: 1.25 }] : [];
              const windows = collectBoostWindows(game, speedMap, extra);
              return computeReadyAt(Number(pl.plantedAt || 0), baseMs, windows) > now;
            }
            return Number(pl.plantedAt || 0) + baseMs > now;
          });
          return { ok: growing, reason: growing ? "" : "Greenhouse Guru: chưa có chậu Greenhouse đang trồng." };
        }
        case "Grease Lightning": {
          const reserves = placedOf(game.oilReserves);
          const oilWindows = typeof collectBoostWindows === "function"
            ? collectBoostWindows(
              game,
              { "Stag Shrine": 1.35 },
              typeof weatherFloodWindows === "function" ? weatherFloodWindows(game) : []
            ) : [];
          const refilling = reserves.some(([, r]) => {
            const oil = r?.oil;
            if (!oil) return false;
            const baseMs = oil.baseDurationMs ?? 20 * 3600 * 1000;
            const readyAt = typeof computeReadyAt === "function"
              ? computeReadyAt(Number(oil.drilledAt || 0), baseMs, oilWindows)
              : Number(oil.drilledAt || 0) + baseMs;
            return now <= readyAt;
          });
          return { ok: refilling, reason: refilling ? "" : "Grease Lightning: chưa có mỏ dầu đang hồi." };
        }
        default:
          return { ok: true, reason: "" };
      }
    };
    const getDispatcher = () => {
      const bridge = typeof gameBridge === "function" ? gameBridge(sharedNodes) : null;
      if (typeof bridge?.dispatch === "function") return evt => bridge.dispatch(evt);
      const service = typeof gameContext === "function" ? gameContext(sharedNodes)?.gameService : null;
      if (typeof service?.send === "function") return evt => service.send(evt);
      return null;
    };
    const unlockedSkills = SUPPORTED_POWER_SKILLS.filter(name =>
      Object.hasOwn(game.bumpkin?.skills || {}, name));
    renderPowerSkills(unlockedSkills, game);
    if (!power) {
      const now = Date.now();
      const chosenSkills = unlockedSkills.filter(isSelectedSkill);
      let firstBlocked = "";
      const selectedSkills = chosenSkills.filter(name => {
        const check = checkSkill(name, now);
        if (!check.ok && !firstBlocked) firstBlocked = check.reason;
        return check.ok;
      });
      const readySkills = selectedSkills.filter(name => powerReadyAt(game, name) <= now);
      let waiting = "";
      const powerCb = uiEl("power");
      if (!powerCb || !powerCb.checked) waiting = "đang tắt.";
      else if (!unlockedSkills.length) waiting = "chưa mở khóa skill nào.";
      else if (!chosenSkills.length) waiting = "chưa chọn skill nào để tự dùng.";
      else if (pending) waiting = "chờ xác nhận thao tác cuối.";
      else if (Date.now() < nextPowerCheck) waiting = "chờ lần kiểm tra tiếp theo.";
      else if (!selectedSkills.length) waiting = firstBlocked || "đang chờ điều kiện kích hoạt skill.";
      if (waiting) { powerStatus(waiting); return false; }
      if (!readySkills.length) {
        const minutes = Math.max(1, Math.ceil((Math.min(...selectedSkills.map(name => powerReadyAt(game, name))) - now) / 60000));
        powerStatus(`skill đã chọn đang hồi; còn ${Math.floor(minutes / 60)} giờ ${minutes % 60} phút.`);
        return false;
      }
      const dispatch = getDispatcher();
      if (dispatch) {
        const skillName = readySkills[0];
        try {
          dispatch({ type: "skill.used", skill: skillName });
          power = {
            mode: "direct", stage: "verify", started: Date.now(), skillName,
            beforeUses: { ...(game.bumpkin?.previousPowerUseAt || {}) },
          };
          powerStatus(`đang kích hoạt ${skillName}...`);
          return true;
        } catch (err) {
          log(`Power Skills (${skillName}): ${err?.message || err}`, "warn");
          nextPowerCheck = Date.now() + 15000;
          return false;
        }
      }
      nextPowerCheck = Date.now() + 2000;
      const target = powerOpener();
      if (!target) {
        powerStatus("chưa xác định được nút ⚡; chờ giao diện ổn định.");
        return false;
      }
      if (!powerAlertVisible(target.icon, target.opener)) {
        powerStatus("chưa có dấu ! trên nút ⚡; chưa có skill sẵn sàng.");
        return false;
      }
      power = { stage: "open", started: Date.now(), beforeUses: { ...(game.bumpkin.previousPowerUseAt || {}) },
        unlockedSkills, skills: readySkills,
        skillIndex: 0, skillName: "" };
      suspendDialogClosing();
      if (!powerClick(target.opener, "mở Power Skills")) {
        power = null;
        restoreDialogClosing();
      }
      return true;
    }
    const powerCb = uiEl("power");
    if (!powerCb || !powerCb.checked) {
      if (power.mode === "direct") {
        power = null;
        return false;
      }
      stop("Tự dùng Power Skills đã tắt; hãy đóng bảng skill.");
      return true;
    }
    if (power.mode === "direct") {
      const usedAt = game.bumpkin?.previousPowerUseAt?.[power.skillName] ?? 0;
      if (usedAt > (power.beforeUses[power.skillName] ?? 0)) {
        log(`Đã xác nhận dùng ${power.skillName}.`, "success");
        powerStatus(`đã kích hoạt ${power.skillName}.`);
        power = null;
        nextPowerCheck = Date.now() + 5000;
        pending = null;
        return true;
      }
      if (Date.now() - power.started > 6000) {
        log(`Power Skills: chưa xác nhận được ${power.skillName}; thử lại sau.`, "warn");
        power = null;
        nextPowerCheck = Date.now() + 15000;
        return false;
      }
      powerStatus(`đang xác nhận ${power.skillName}...`);
      return true;
    }
    const dialog = powerDialog();
    if (Date.now() - power.started > 15000) {
      if (power.stage === "close" || !dialog) {
        log("Power Skills: quá thời gian chờ; thử lại sau.", "warn");
        power = null;
        nextPowerCheck = Date.now() + 10000;
        return false;
      }
      if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
        log("Power Skills: quá thời gian chờ; tự phục hồi sau 60s.", "warn");
        const closeBtn = powerCloseButton(dialog);
        if (closeBtn) powerClick(closeBtn);
        if (typeof restoreDialogClosing === "function") restoreDialogClosing();
        power = null;
        nextPowerCheck = Date.now() + 60000;
        return false;
      }
      stop("Power Skills quá thời gian chờ; hãy kiểm tra bảng skill thủ công.");
      return true;
    }
    powerStatus(`đang xử lý bước ${power.stage}.`);
    const usedAt = game.bumpkin?.previousPowerUseAt?.[power.skillName] ?? 0;
    if (["confirm", "verify"].includes(power.stage) &&
      usedAt > (power.beforeUses[power.skillName] ?? 0)) {
      log(`Đã xác nhận dùng ${power.skillName}.`, "success");
      power.used = true;
      power.stage = "close";
    }
    if (power.stage === "closing") {
      if (!dialog) {
        nextPowerCheck = Date.now() + (power.used ? 10000 : 60000);
        power = null;
        restoreDialogClosing();
        pending = null;
      }
      return true;
    }
    if (power.stage === "close") {
      if (!dialog) {
        nextPowerCheck = Date.now() + (power.used ? 10000 : 60000);
        power = null;
        restoreDialogClosing();
        pending = null;
        return true;
      }
      if (powerClick(powerCloseButton(dialog), "đóng Power Skills")) power.stage = "closing";
      return true;
    }
    if (!dialog) return true;
    if (power.stage === "open") {
      while (power.skills[power.skillIndex] &&
        (!isSelectedSkill(power.skills[power.skillIndex]) ||
          powerReadyAt(game, power.skills[power.skillIndex]) > Date.now()))
        power.skillIndex++;
      power.skillName = power.skills[power.skillIndex] || "";
      const openCheck = power.skillName ? checkSkill(power.skillName, Date.now()) : { ok: true, reason: "" };
      if (!power.skillName) { power.stage = "close"; }
      else if (!openCheck.ok) {
        powerStatus(openCheck.reason || `Bỏ qua ${power.skillName}: chưa đủ điều kiện.`);
        power.skillIndex++;
      }
      else {
        const card = selectedPowerSkill(dialog, power.skillName, sharedNodes) ? true : powerCard(dialog, power.skillName, sharedNodes);
        if (card === true || (card && powerClick(card, `chọn ${power.skillName}`))) {
          power.stage = "selected";
          power.selectedAt = Date.now();
        } else {
          powerStatus(`chưa tìm thấy thẻ ${power.skillName} có thể bấm; hãy kiểm tra bảng skill.`);
        }
      }
      return true;
    }
    const skillName = power.skillName;
    if (!skillName) return true;
    if (["selected", "confirm"].includes(power.stage) && !isSelectedSkill(skillName)) {
      power.stage = "close";
      return true;
    }
    if (power.stage === "selected" && !selectedPowerSkill(dialog, skillName, sharedNodes)) {
      if (Date.now() - power.selectedAt >= 1800) {
        powerStatus(`không xác nhận được mục ${skillName}; bỏ qua.`);
        power.skillIndex++;
        power.stage = "open";
      }
      return true;
    }
    if (["selected", "confirm"].includes(power.stage)) {
      const recheck = checkSkill(skillName, Date.now());
      if (!recheck.ok) {
        powerStatus(`Bỏ qua ${skillName}: ${recheck.reason}`);
        power.skillIndex++;
        power.stage = "open";
      }
    }
    if (power.stage === "selected") {
      if (!/Power Skill Ready/.test(dialog.textContent)) {
        powerStatus(`${skillName} chưa sẵn sàng; thử skill đã chọn tiếp theo.`);
        power.skillIndex++;
        power.stage = "open";
      } else {
        const use = powerButton(dialog, "Use");
        if (use && !powerButton(dialog, "Cancel") && powerClick(use, `sử dụng ${skillName}`)) {
          power.stage = "confirm";
          power.confirmAt = Date.now();
        }
      }
    } else if (power.stage === "confirm") {
      if (/Power Skill Ready/.test(dialog.textContent) && powerButton(dialog, "Cancel") &&
        powerClick(powerButton(dialog, "Use"), `xác nhận ${skillName}`)) {
        power.stage = "verify";
      } else if (Date.now() - power.confirmAt >= 1500) {
        // Some skills activate immediately without a second confirmation dialog.
        power.stage = "verify";
      }
    }
    return true;
  }

