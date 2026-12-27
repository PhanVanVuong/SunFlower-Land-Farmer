  function powerStatus(message) {
    const pStatus = uiEl("power-status");
    const text = `Power Skills: ${message}`;
    if (pStatus && pStatus.textContent !== text) pStatus.textContent = text;
  }

  function renderPowerSkills(skills, game = null, force = false) {
    const list = uiEl("power-skills-list");
    if (!list) return;
    const skillArr = Array.isArray(skills) ? skills : [];
    renderPowerSkills._lastSkills = skillArr;
    if (game) renderPowerSkills._lastGame = game;
    if (!force && ((typeof document !== "undefined" && document.hidden) ||
      (typeof isMinimized !== "undefined" && isMinimized) || uiEl("power-settings")?.hidden)) return;
    const unlockedSet = new Set(skillArr);
    const ordered = [
      ...SUPPORTED_POWER_SKILLS.filter(name => unlockedSet.has(name)),
      ...SUPPORTED_POWER_SKILLS.filter(name => !unlockedSet.has(name)),
    ];
    const structKey = ordered.map(name => `${name}:${unlockedSet.has(name) ? 1 : 0}`).join("|");
    if (structKey !== list.dataset.skills) {
      list.dataset.skills = structKey;
      list.replaceChildren(...ordered.map(name => {
        const unlocked = unlockedSet.has(name);
        const label = document.createElement("label");
        label.dataset.powerSkillCard = name;
        if (!unlocked) label.className = "ps-locked";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.dataset.powerSkill = name;
        input.checked = unlocked && Boolean(powerSkillSelections[name]);
        input.disabled = !unlocked;
        if (unlocked) {
          input.addEventListener("change", () => {
            powerSkillSelections[name] = input.checked;
            saveSettings();
          });
        }
        const info = document.createElement("span");
        info.className = "ps-info";
        const title = document.createElement("span");
        title.className = "ps-name";
        title.textContent = name;
        const meta = document.createElement("span");
        meta.className = "ps-meta";
        info.append(title, meta);
        label.append(input, info);
        return label;
      }));
    }
    const refGame = game || renderPowerSkills._lastGame;
    const now = Date.now();
    for (const label of list.children || []) {
      const name = label.dataset?.powerSkillCard;
      const meta = label.querySelector?.(".ps-meta");
      if (!name || !meta) continue;
      let nextText = "Chưa mở khóa", nextCls = "ps-meta";
      if (unlockedSet.has(name)) {
        if (refGame && typeof powerReadyAt === "function") {
          const readyAt = powerReadyAt(refGame, name);
          if (readyAt <= now) {
            nextText = "Sẵn sàng";
            nextCls = "ps-meta ready";
          } else {
            const mins = Math.max(1, Math.ceil((readyAt - now) / 60000));
            const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
            nextText = d > 0 ? `Còn ${d}n ${h}g` : h > 0 ? `Còn ${h}g ${m}p` : `Còn ${m}p`;
            nextCls = "ps-meta cd";
          }
        } else {
          nextText = "Đã mở khóa";
        }
      }
      if (meta.textContent !== nextText) meta.textContent = nextText;
      if (meta.className !== nextCls) meta.className = nextCls;
    }
  }

  function clickableElement(el) {
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      if (node.matches('[disabled],[aria-disabled="true"],[inert]')) return null;
      const key = Object.keys(node).find(k => k.startsWith("__reactProps$"));
      if (key && typeof node[key]?.onClick === "function") return node;
      if (node.matches('button,[role="button"]')) return node;
    }
    return null;
  }

  const seedControls = Object.fromEntries(["crop", "fruit"].map(kind => [kind, {
    selected: uiEl(`${kind}-seed`),
    fertilizer: uiEl(`${kind}-fertilizer`),
    status: uiEl(`${kind}-seed-status`),
    priorities: [1, 2, 3, 4].map(rank => ui.querySelector(rank === 2 ? `#${kind}-backup-seed` : `#${kind}-priority-${rank}`)),
  }]));
  const autoNextSeedControl = uiEl("auto-next-seed");
  function activeSeedPlan(kind, game) {
    const season = game?.season?.season;
    if (typeof seasonalPresets !== "undefined" && season && seasonalPresets[kind]?.[season]) {
      return seasonalPresets[kind][season];
    }
    const controls = seedControls[kind];
    const seeds = (controls.priorities || []).map(s => s?.value || "none");
    const legacyFert = controls.fertilizer?.value?.trim() || "none";
    const fertAllCtrl = uiEl(`${kind}-fert-all`);
    const fertCount = typeof fertAllCtrl?.checked === "boolean"
      ? (fertAllCtrl.checked ? 4 : 1)
      : (kind === "crop" ? (autoNextSeedControl.checked ? 4 : 1) : 1);
    const ferts = seeds.map((_, i) => (i < fertCount ? legacyFert : "none"));
    return { seeds, ferts };
  }
  function selectAvailableSeed(game) {
    for (const kind of ["crop", "fruit"]) {
      if (!enabled[kind]) continue;
      const controls = seedControls[kind];
      const select = controls.selected;
      const plan = activeSeedPlan(kind, game);
      const allowed = kind === "crop" ? seasonalCropSeeds(game.season?.season, game) : seasonalFruitSeeds(game);
      const ranks = autoNextSeedControl.checked ? [1, 2, 3, 4] : [1];
      const next = ranks.map(rank => plan.seeds[rank - 1] || "none")
        .find(seed => seed !== "none" && (!allowed || allowed.includes(seed)) && Number(game.inventory[seed] ?? 0) >= 1);
      const value = next || "";
      const seedStatus = controls.status;
      const message = next ? `Hạt đang dùng: ${next} · còn ${Number(game.inventory[next] ?? 0)}.`
        : ranks.map(rank => {
          const seed = plan.seeds[rank - 1] || "none";
          return seed === "none" ? null : `${seed}: ${Number(game.inventory[seed] ?? 0)}${allowed && !allowed.includes(seed) ? " (ngoài mùa/sự kiện)" : ""}`;
        }).filter(Boolean).join(" · ") || "Chưa chọn hạt.";
      if (seedStatus.textContent !== message) seedStatus.textContent = message;
      if (next && ![...select.options].some(option => option.value === next))
        select.append(new Option(next, next));
      if (select.value === value) continue;
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      log(next ? `Chọn ${next} theo thứ tự ưu tiên ${kind}.` : `Chưa có hạt ${kind} phù hợp trong 4 ô đã chọn; đang chờ.`);
    }
  }

  function scan(nodes = null) {
    const root = reactRoot();
    if (!root) throw new Error("Không tìm thấy React Fiber; adapter chưa tương thích.");
    nodes ??= fibers(root);
    const context = gameContext(nodes);
    const service = context?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const game = snapshot?.context?.state;
    if (!game?.inventory || !game.crops) throw new Error("Không đọc được trạng thái game.");
    syncCropSeason(game);
    selectAvailableSeed(game);
    syncSaltNodeStatus(game);
    if (typeof syncCraftingOptions === "function") syncCraftingOptions(game);

    const tables = { wood: game.trees, stone: game.stones, crop: game.crops, fruit: game.fruitPatches };
    const candidates = new Map();
    const recoveringTrees = new Map();
    const needsTreeRecovery = uiEl("power").checked;
    const waiting = new Set();
    const cropSeed = seedControls.crop.selected.value.trim();
    const cropPlan = typeof activeSeedPlan === "function" ? activeSeedPlan("crop", game) : {
      seeds: seedControls.crop.priorities.map(s => s.value),
      ferts: (() => {
        const f = seedControls.crop.fertilizer.value.trim();
        const c = uiEl("crop-fert-all");
        const n = typeof c?.checked === "boolean" ? (c.checked ? 4 : 1) : (autoNextSeedControl.checked ? 4 : 1);
        return [0, 1, 2, 3].map(i => i < n ? f : "none");
      })(),
    };
    const cropFertMap = new Map();
    for (let i = 0; i < cropPlan.seeds.length; i++) {
      const s = cropPlan.seeds[i], f = cropPlan.ferts[i];
      if (s && s !== "none" && f && f !== "none") {
        const name = s.replace(/ Seed$/, "");
        if (!cropFertMap.has(name)) cropFertMap.set(name, f);
      }
    }
    const fruitSeed = seedControls.fruit.selected.value.trim();
    const fruitPlan = typeof activeSeedPlan === "function" ? activeSeedPlan("fruit", game) : {
      seeds: (seedControls.fruit.priorities || []).map(s => s.value),
      ferts: (() => {
        const f = seedControls.fruit.fertilizer.value.trim();
        const c = uiEl("fruit-fert-all");
        const n = typeof c?.checked === "boolean" && seedControls.fruit.priorities?.length ? (c.checked ? 4 : 1) : 1;
        return [0, 1, 2, 3].map(i => i < n ? f : "none");
      })(),
    };
    const fruitFertMap = new Map();
    if (fruitPlan.seeds.length) {
      for (let i = 0; i < fruitPlan.seeds.length; i++) {
        const s = fruitPlan.seeds[i], f = fruitPlan.ferts[i];
        if (s && s !== "none" && f && f !== "none") {
          const name = s.replace(/ (Seed|Plant)$/, "");
          if (!fruitFertMap.has(name)) fruitFertMap.set(name, f);
        }
      }
    } else if (fruitSeed && seedControls.fruit.fertilizer?.value?.trim() && seedControls.fruit.fertilizer.value.trim() !== "none") {
      fruitFertMap.set(fruitSeed.replace(/ (Seed|Plant)$/, ""), seedControls.fruit.fertilizer.value.trim());
    }
    let requiredItem = null;
    const requireItem = item => {
      if (!item || item === "none") {
        waiting.add("Chưa chọn được hạt Fruit còn trong kho theo thứ tự ưu tiên.");
        return false;
      }
      if (Number(game.inventory[item] ?? 0) < 1) {
        waiting.add(`Hết ${item} trong kho.`);
        return false;
      }
      if (context.selectedItem !== item && typeof context.shortcutItem !== "function") {
        waiting.add(`Hãy chọn ${item} trên thanh công cụ game (đang chọn ${context.selectedItem || "trống"}).`);
        return false;
      }
      requiredItem = item;
      return true;
    };

    for (const f of nodes) {
      requiredItem = null;
      if (typeof f.type === "string") continue;
      const p = f.memoizedProps;
      if (!p || typeof p !== "object") continue;

      const treeID = needsTreeRecovery ? recoveringTreeID(f, game.trees) : null;
      if (treeID !== null) recoveringTrees.set(treeID, p.timeLeft);

      let kind, action, fruitHost;
      // FruitTree renders a host whose handler identifies the live growth stage.
      // Reuse that decision so boosts/cooldowns stay owned by the game.
      if (["plantTree", "harvestFruit", "removeTree", "fertilise"].every(key =>
        typeof p[key] === "function")) {
        const host = f.child;
        const handler = host?.memoizedProps?.onClick;
        fruitHost = host?.stateNode;
        if (handler === p.harvestFruit) { kind = "fruit"; action = "thu hoạch"; }
        else if (handler === p.removeTree) {
          if (!p.hasAxes) { if (enabled.fruit) waiting.add("Không đủ Axe để chặt cây trái đã hết lượt thu hoạch."); continue; }
          kind = "fruitStump"; action = "chặt gốc trái cây";
        } else if (handler === p.plantTree) {
          kind = "fruit";
          action = "trồng";
        } else if (handler === p.fertilise && !p.fertiliser &&
          fruitFertMap.size > 0) {
          kind = "fruit"; action = "bón phân fruit";
        }
      }
      if (enabled.wood && p.hasTool === false && "showHelper" in p && "touchCount" in p)
        waiting.add("Không đủ Axe để chặt cây gỗ.");
      if (p.hasTool === true && typeof p.touchCount === "number" && p.island && p.season) {
        if ("stoneRockName" in p) kind = "stone";
        else if ("id" in p && "showHelper" in p) kind = "wood";
        action = "khai thác";
      } else if ("cropName" in p && "stage" in p && p.island) {
        kind = "crop";
        const needsFertilizer = cropFertMap.size > 0;

        if (p.stage === "ready" && p.cropName) {
          action = "thu hoạch";
        } else if (!p.cropName && p.stage === undefined) {
          action = "trồng";
        } else if (p.cropName && ["seedling", "halfway", "almost"].includes(p.stage) && needsFertilizer) {
          action = "bón phân crop";
        }
      }

      if (!kind || !action) continue;
      if (!enabled[kind === "fruitStump" ? "fruit" : kind]) continue;
      const targetTable = kind === "fruitStump" ? game.fruitPatches : tables[kind];
      const id = resourceID(f, targetTable);
      const el = fruitHost || clickHost(f);
      if (id === null || !el) continue;

      const resource = targetTable[id];

      if (kind === "crop") {
        const seed = cropSeed;
        if (action === "trồng" && !seed) {
          const ranks = uiEl("auto-next-seed").checked ? [1, 2, 3, 4] : [1];
          const details = ranks.map(rank => {
            const name = cropPlan.seeds[rank - 1] || "none";
            return name === "none" ? null : `${name}: ${Number(game.inventory[name] ?? 0)}`;
          }).filter(Boolean);
          waiting.add(`Crop đang chờ hạt: ${details.join(", ") || "chưa chọn hạt"}.${ranks.length === 1 ? " Chế độ 1 → 4 đang tắt." : ""}`);
          continue;
        }

        if (action === "bón phân crop") {
          const fert = resource.crop ? cropFertMap.get(resource.crop.name) : null;
          if (!fert || resource.fertiliser || !requireItem(fert)) continue;
        }

        if (action === "trồng") {
          if (!seasonalCropSeeds(game.season?.season, game).includes(seed)) {
            waiting.add("Chưa có hạt Crop phù hợp mùa hiện tại.");
            continue;
          }
          if (resource.crop || !requireItem(seed)) continue;
        }
      }

      if (kind === "fruit") {
        const seed = fruitSeed;

        if (action === "bón phân fruit") {
          const fert = resource.fruit ? fruitFertMap.get(resource.fruit.name) : null;
          if (!fert || resource.fertiliser || !requireItem(fert)) continue;
        }

        if (action === "trồng") {
          if (resource.fruit || !requireItem(seed)) continue;
        }
      }

      const key = `${kind}:${id}`;
      // Several fibers can identify the same plot. Perform layout reads only
      // once, and only after inventory and growth checks have passed.
      if (candidates.has(key) || !visible(el)) continue;
      candidates.set(key, { key, kind, id, el, action, requiredItem, touchCount: p.touchCount, before: fingerprint(resource) });
    }
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const isPhaser = Boolean(bridge || (typeof document !== "undefined" && !document.getElementById("genesisBlock") && document.querySelector("canvas")));
    if (isPhaser) {
      const now = Date.now();
      const surfaces = [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles].filter(Boolean);
      const hasBuilt = name => typeof hasBuiltCollectible === "function"
        ? hasBuiltCollectible(game, name, now)
        : surfaces.some(s => Array.isArray(s?.[name]) && s[name].some(item =>
            Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
              Number(item.readyAt ?? 0) <= now && !item.used)));
      if (enabled.crop) {
        const seed = cropSeed;
        const allowedCrops = seasonalCropSeeds(game.season?.season, game);
        for (const [id, plot] of Object.entries(game.crops || {})) {
          if (!Number.isFinite(plot?.x) || !Number.isFinite(plot?.y)) continue;
          if (phaserPlotWeatherLocked(id, plot, game, now)) continue;
          const key = `crop:${id}`;
          if (candidates.has(key)) continue;
          requiredItem = null;
          if (plot.crop) {
            const slotFert = cropFertMap.get(plot.crop.name);
            if (phaserCropReady(plot, game, now)) {
              candidates.set(key, {
                key, kind: "crop", id: String(id), action: "thu hoạch", phaser: true, bridge, service,
                event: { type: "crop.harvested", index: String(id) },
                before: fingerprint(plot),
              });
            } else if (slotFert && !plot.fertiliser && requireItem(slotFert)) {
              candidates.set(key, {
                key, kind: "crop", id: String(id), action: "bón phân crop", requiredItem, phaser: true, bridge, service,
                event: { type: "plot.fertilised", plotID: String(id), fertiliser: slotFert },
                before: fingerprint(plot),
              });
            }
          } else {
            if (!phaserPlotFertile(id, game, now)) continue;
            if (!seed) {
              const ranks = uiEl("auto-next-seed").checked ? [1, 2, 3, 4] : [1];
              const details = ranks.map(rank => {
                const name = cropPlan.seeds[rank - 1] || "none";
                return name === "none" ? null : `${name}: ${Number(game.inventory[name] ?? 0)}`;
              }).filter(Boolean);
              waiting.add(`Crop đang chờ hạt: ${details.join(", ") || "chưa chọn hạt"}.${ranks.length === 1 ? " Chế độ 1 → 4 đang tắt." : ""}`);
            } else if (!allowedCrops.includes(seed)) {
              waiting.add("Chưa có hạt Crop phù hợp mùa hiện tại.");
            } else if (requireItem(seed)) {
              candidates.set(key, {
                key, kind: "crop", id: String(id), action: "trồng", requiredItem, seedItem: seed, phaser: true, bridge, service,
                before: fingerprint(plot),
              });
            }
          }
        }
        if (![...candidates.values()].some(c => c.kind === "crop") && now - _lastCropDiagAt > 60000) {
          _lastCropDiagAt = now;
          const entries = Object.entries(game.crops || {}).filter(([, p]) => p?.crop);
          const sample = entries.map(([id, p]) => {
            const baseMs = p.crop.baseDurationMs ?? (CROP_GROW_SECONDS[p.crop.name] || 60) * 1000;
            const accrued = workAccruedAt(p.crop.plantedAt, now, phaserCropWindows(p, game));
            return { id, name: p.crop.name, leftS: Math.round((baseMs - accrued) / 1000), baseS: Math.round(baseMs / 1000), fert: p.fertiliser?.name || null, locked: phaserPlotWeatherLocked(id, p, game, now) };
          }).sort((a, b) => a.leftS - b.leftS).slice(0, 3);
          if (sample.length) console.info("[AutoBot] Crop scan (0 ready):", { totalPlots: Object.keys(game.crops || {}).length, bridge: Boolean(bridge), sample });
        }
      }
      if (enabled.fruit) {
        const seed = fruitSeed;
        const allowedFruits = seasonalFruitSeeds(game);
        const hasBeaver = hasBuilt("Foreman Beaver");
        const noAxeSkill = Boolean(game.bumpkin?.skills?.["No Axe No Worries"]);
        for (const [id, patch] of Object.entries(game.fruitPatches || {})) {
          if (!Number.isFinite(patch?.x) || !Number.isFinite(patch?.y)) continue;
          const stage = phaserFruitStage(patch, game, now);
          requiredItem = null;
          if (stage === "Replenished") {
            const key = `fruit:${id}`;
            if (!candidates.has(key)) candidates.set(key, {
              key, kind: "fruit", id: String(id), action: "thu hoạch", phaser: true, bridge, service,
              event: { type: "fruit.harvested", index: String(id) },
              before: fingerprint(patch),
            });
          } else if (stage === "Dead") {
            if (!hasBeaver && !noAxeSkill && Number(game.inventory?.Axe || 0) < 1) {
              waiting.add("Không đủ Axe để chặt cây trái đã hết lượt thu hoạch.");
              continue;
            }
            const key = `fruitStump:${id}`;
            if (!candidates.has(key)) candidates.set(key, {
              key, kind: "fruitStump", id: String(id), action: "chặt gốc trái cây", phaser: true, bridge, service,
              event: { type: "fruitTree.removed", index: String(id), selectedItem: "Axe" },
              before: fingerprint(patch),
            });
          } else if (stage === "Empty") {
            const key = `fruit:${id}`;
            if (seed && allowedFruits.includes(seed) && !candidates.has(key) && requireItem(seed)) candidates.set(key, {
              key, kind: "fruit", id: String(id), action: "trồng", requiredItem, phaser: true, bridge, service,
              event: { type: "fruit.planted", index: String(id), seed },
              before: fingerprint(patch),
            });
          } else if (!patch.fertiliser && patch.fruit?.name) {
            const slotFert = fruitFertMap.get(patch.fruit.name);
            if (slotFert && requireItem(slotFert)) {
              const key = `fruit:${id}`;
              if (!candidates.has(key)) candidates.set(key, {
                key, kind: "fruit", id: String(id), action: "bón phân fruit", requiredItem, phaser: true, bridge, service,
                event: { type: "fruitPatch.fertilised", patchID: String(id), fertiliser: slotFert },
                before: fingerprint(patch),
              });
            }
          }
        }
      }
      if (enabled.wood || needsTreeRecovery) {
        const hasBeaver = hasBuilt("Foreman Beaver");
        const hasLogger = Number(game.inventory?.Logger || 0) >= 1;
        for (const [id, tree] of Object.entries(game.trees || {})) {
          if (!Number.isFinite(tree?.x) || !Number.isFinite(tree?.y)) continue;
          const readyAt = phaserTreeReadyAt(tree, game);
          if (now <= readyAt) {
            if (needsTreeRecovery) recoveringTrees.set(String(id), Math.max(1, (readyAt - now) / 1000));
            continue;
          }
          if (!enabled.wood) continue;
          const reqAxe = hasBeaver ? 0 : (hasLogger ? 0.5 : 1) * (tree.multiplier ?? 1);
          if (Number(game.inventory?.Axe || 0) < reqAxe) {
            waiting.add("Không đủ Axe để chặt cây gỗ.");
            continue;
          }
          const key = `wood:${id}`;
          if (!candidates.has(key)) candidates.set(key, {
            key, kind: "wood", id: String(id), action: "khai thác", phaser: true, bridge, service,
            event: { type: "timber.chopped", index: String(id), item: "Axe" },
            before: fingerprint(tree),
          });
        }
      }
      if (enabled.stone) {
        for (const [id, rock] of Object.entries(game.stones || {})) {
          if (!Number.isFinite(rock?.x) || !Number.isFinite(rock?.y)) continue;
          if (now <= phaserStoneReadyAt(rock, game)) continue;
          const reqPick = rock.multiplier ?? 1;
          if (Number(game.inventory?.Pickaxe || 0) < reqPick) {
            waiting.add("Không đủ Pickaxe để đào đá.");
            continue;
          }
          const key = `stone:${id}`;
          if (!candidates.has(key)) candidates.set(key, {
            key, kind: "stone", id: String(id), action: "khai thác", phaser: true, bridge, service,
            event: { type: "stoneRock.mined", index: String(id) },
            before: fingerprint(rock),
          });
        }
      }
    }
    // Finish harvesting/planting the crop batch before switching to fertiliser.
    // Only actionable plots count, so unavailable seeds do not block fertilising.
    const cropPlantingPending = [...candidates.values()].some(candidate =>
      candidate.kind === "crop" && ["thu hoạch", "trồng"].includes(candidate.action));
    if (cropPlantingPending) {
      for (const [key, candidate] of candidates) {
        if (candidate.kind === "crop" && candidate.action === "bón phân crop") candidates.delete(key);
      }
    }
    return { candidates, tables, game, context, recoveringTrees, waiting: [...waiting], saveState: {
      playing: snapshot.matches?.("playing") === true,
      autosaving: snapshot.matches?.("autosaving") === true,
      unsaved: Array.isArray(snapshot.context?.actions) ? snapshot.context.actions.length : null,
    } };
  }

