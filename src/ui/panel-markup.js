  const PANEL_GA = "https://sunflower-land.com/game-assets";
  const PANEL_RAW = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
  const PANEL_GAME_ICONS = Object.freeze({
    "tab-farm": `${PANEL_GA}/icons/plant.png`,
    "tab-mining": `${PANEL_GA}/tools/stone_pickaxe.png`,
    "tab-care": `${PANEL_GA}/resources/animals/chicken.png`,
    "tab-cooking": `${PANEL_GA}/buildings/fire_pit.png`,
    "tab-craft": `${PANEL_GA}/tools/hammer.png`,
    "tab-delivery": `${PANEL_GA}/icons/basket.png`,
    "tab-social": `${PANEL_GA}/icons/heart.png`,
    "tab-settings": `${PANEL_GA}/icons/settings.png`,
    crop: `${PANEL_GA}/crops/sprout.webp`,
    fruit: `${PANEL_RAW}/resources/apple.png`,
    flower: `${PANEL_RAW}/flowers/red_pansy.webp`,
    speed: `${PANEL_GA}/icons/stopwatch.png`,
    wood: `${PANEL_GA}/resources/tree.png`,
    stone: `${PANEL_GA}/resources/stone.png`,
    saltNode: `${PANEL_GA}/tools/salt_rake.webp`,
    hen: `${PANEL_GA}/buildings/hen_house.png`,
    pet: `${PANEL_GA}/buildings/pet_house_red.webp`,
    honey: `${PANEL_RAW}/resources/honey.png`,
    compost: `${PANEL_GA}/composters/composter_basic.webp`,
    firepit: `${PANEL_GA}/buildings/fire_pit.png`,
    kitchen: `${PANEL_GA}/buildings/kitchen.png`,
    bakery: `${PANEL_GA}/buildings/bakery.png`,
    deli: `${PANEL_GA}/buildings/deli.png`,
    smoothie: `${PANEL_RAW}/food/purple_smoothie.png`,
    fishmarket: `${PANEL_GA}/buildings/fish_market.webp`,
    salt: `${PANEL_GA}/buildings/aging_shed_1.webp`,
    crafting: `${PANEL_RAW}/buildings/crafting_table.webp`,
    delivery: `${PANEL_GA}/buildings/bounty_board.png`,
    social: `${PANEL_GA}/icons/player.png`,
    gift: `${PANEL_RAW}/icons/gift.png`,
    priority: `${PANEL_GA}/icons/drag.png`,
    power: `${PANEL_GA}/icons/lightning.png`,
    map: `${PANEL_GA}/icons/world.webp`,
    backup: `${PANEL_RAW}/icons/save.webp`,
    general: `${PANEL_GA}/icons/settings.png`,
    "hen-care": `${PANEL_GA}/icons/heart.png`,
    "hen-feed": `${PANEL_GA}/animals/foods/omnifeed.webp`,
    "hen-food-kernel": `${PANEL_GA}/animals/foods/kernel_blend_v2.webp`,
    "hen-food-hay": `${PANEL_GA}/animals/foods/hay.webp`,
    "hen-food-barley": `${PANEL_GA}/animals/foods/nutri_barley_v2.webp`,
    "hen-food-mixed": `${PANEL_GA}/animals/foods/mixed_grain_v2.webp`,
    "hen-collect": `${PANEL_GA}/resources/animals/egg.png`,
    "hen-cure": `${PANEL_GA}/animals/foods/barn_delight.webp`,
    "hen-bounty-ticket": `${PANEL_RAW}/icons/ticket.png`,
    "hen-bounty-coins": `${PANEL_GA}/ui/coins.png`,
    "hen-auto-buy": `${PANEL_GA}/resources/animals/chicken.png`,
    "auto-buy-axe": `${PANEL_GA}/tools/axe.png`,
    "auto-buy-pickaxe": `${PANEL_GA}/tools/stone_pickaxe.png`,
    "auto-buy-salt-rake": `${PANEL_GA}/tools/salt_rake.webp`,
    "auto-daily-shipment": `${PANEL_RAW}/icons/chest.png`,
    "auto-axe-restock": `${PANEL_RAW}/icons/gem.webp`,
    "buy-seed-crop": `${PANEL_GA}/icons/seeds.png`,
    "buy-seed-fruit": `${PANEL_RAW}/resources/apple.png`,
    "buy-seed-flower": `${PANEL_RAW}/flowers/sunpetal_seed.webp`,
    "auto-harvest-flower": `${PANEL_RAW}/flowers/red_pansy.webp`,
    "auto-plant-flower": `${PANEL_GA}/icons/seedling.png`,
    "auto-map-view": `${PANEL_GA}/icons/world.webp`,
    "compost-bin": `${PANEL_GA}/composters/composter_basic.webp`,
    "compost-turbo": `${PANEL_GA}/composters/composter_advanced.webp`,
    "compost-premium": `${PANEL_GA}/composters/composter_expert.webp`,
    "auto-next-seed": `${PANEL_GA}/icons/arrow_right.png`,
    "auto-recover": `${PANEL_GA}/icons/confirm.png`,
    "auto-continue-disaster": `${PANEL_GA}/icons/sunflorea.png`,
    "auto-close-dialog": `${PANEL_GA}/icons/close.png`,
    "auto-daily-reward": `${PANEL_RAW}/icons/letter.png`,
    "auto-reward-box": `${PANEL_RAW}/icons/chest.png`,
    "auto-love-island": `${PANEL_RAW}/rewardBoxes/bronze_love_box.webp`,
    "auto-gift-claim": `${PANEL_RAW}/icons/gift.png`,
    "auto-gift-send": `${PANEL_RAW}/icons/love_letter.png`,
    "auto-solve-captcha": `${PANEL_GA}/icons/search.png`,
    "anti-ban-jitter": `${PANEL_GA}/icons/timer.png`,
    "anti-ban-break": `${PANEL_GA}/icons/sleeping.webp`,
    "auto-reload": `${PANEL_GA}/icons/stopwatch.png`,
    "auto-giant-fruit": `${PANEL_RAW}/resources/orange.png`,
    "pet-wake": `${PANEL_GA}/icons/heart.png`,
    "pet-feed": `${PANEL_RAW}/food/pumpkin_soup.png`,
    "pet-auto-cook": `${PANEL_GA}/buildings/fire_pit.png`,
    "delivery-sfl": `${PANEL_RAW}/icons/flower_token.webp`,
    "delivery-coins": `${PANEL_GA}/ui/coins.png`,
    "delivery-ticket": `${PANEL_RAW}/icons/ticket.png`,
    "delivery-confirm": `${PANEL_GA}/icons/confirm.png`,
    "delivery-heart": `${PANEL_RAW}/icons/delivery_heart.webp`,
    "delivery-medal": `${PANEL_RAW}/icons/red_medal_short.webp`,
    "delivery-npc-fallback": `${PANEL_RAW}/npcs/silhouette.webp`,
    "delivery-ticket-duende": `${PANEL_RAW}/icons/beetle_wing.webp`,
    "delivery-ticket-ascension": `${PANEL_RAW}/icons/shiny_feather.webp`,
    "delivery-ticket-salt": `${PANEL_RAW}/icons/salt_rock_ticket.webp`,
  });
  function panelIconHtml(key, fallback = "") {
    const src = PANEL_GAME_ICONS[key];
    if (!src) return fallback;
    const fb = String(fallback || "").replace(/"/g, "&quot;");
    return `<img class="panel-game-icon" src="${src}" alt="" loading="lazy" data-fallback="${fb}">`;
  }
  const host = document.createElement("div");
  host.id = "sfl-auto-farmer";
  host.style.cssText = "position:fixed;right:12px;top:80px;z-index:2147483647;display:block;visibility:visible;opacity:1";
  const ui = host.attachShadow({ mode: "open" });
  ui.innerHTML = `
    <style>
      :host{all:initial;--bg:#101b1b;--card:#172625;--line:#344a44;--muted:#a4b7af;--accent:#b4e181;--text:#eef5e9;color-scheme:dark}
      *{box-sizing:border-box} [hidden]{display:none!important}
      section{font:12px/1.5 "Segoe UI",system-ui,sans-serif;color:var(--text);background:var(--bg);border:1px solid #526457;border-radius:16px;width:320px;max-width:calc(100vw - 24px);padding:12px;box-shadow:0 18px 48px #0006;display:flex;flex-direction:column;overflow:hidden;max-height:calc(100vh - var(--panel-top,80px) - 12px)}
      :host([data-wide]) section{width:400px}
      #drag-handle{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0;padding:0 0 8px;cursor:grab;touch-action:none;user-select:none}
      #drag-handle.dragging{cursor:grabbing}.brand{display:flex;align-items:center;gap:7px;min-width:0;flex:1}.brand-icon{display:grid;place-items:center;width:28px;height:28px;border-radius:8px;background:#293d26;font-size:16px;overflow:hidden;flex:none}.brand-row{display:flex;align-items:center;gap:5px;min-width:0;flex-wrap:nowrap}.brand-title{font-size:13px;font-weight:700;letter-spacing:.2px;white-space:nowrap}.brand-ver{font-size:9px;font-weight:700;padding:1px 5px;border-radius:5px;background:#1d3326;border:1px solid #3c5c43;color:#a8d982;letter-spacing:.3px;flex:none}
      #run-state{display:inline-flex;align-items:center;gap:4px;font-size:9.5px;font-weight:600;padding:1px 6px;border-radius:999px;background:#15251f;border:1px solid #2b4036;white-space:nowrap;flex:none}#run-state::before{content:'●';font-size:7px}
      button,input,select{font:inherit}button{cursor:pointer;border:1px solid var(--line);background:#22332e;color:var(--text);border-radius:8px;padding:7px 10px;margin:0;min-height:30px}button:hover{background:#30493c;border-color:#7c9c6e}button:disabled{opacity:.4;cursor:default}
      .header-actions{display:flex;align-items:center;gap:4px;flex:none}#mini-toggle-btn,#width-btn,#minimize-btn{flex:none;width:26px;height:26px;min-height:26px;padding:0;background:transparent;color:var(--muted)}#mini-toggle-btn{display:none;font-size:11px;font-weight:700;background:var(--accent);border-color:var(--accent);color:#182813}#mini-toggle-btn.is-running{background:#352726;border-color:#66433b;color:#ffc4b7}#mini-toggle-btn.is-confirming{background:#7f1d1d;border-color:#ef4444;color:#fff}#width-btn{font-size:13px}#minimize-btn{font-size:18px;color:var(--text)}
      #panel-controls{flex-shrink:0;padding-bottom:6px}.actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}.actions button{font-weight:700;min-height:32px}#start{background:var(--accent);border-color:var(--accent);color:#182813}#stop{color:#ffc4b7;background:#352726;border-color:#66433b}
      .panel-nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));background:#0b1515;padding:3px;border-radius:10px;margin-top:7px;gap:3px}.panel-nav button{position:relative;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:4px 2px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);min-height:38px;line-height:1.15}.panel-nav button:hover{background:#182924;color:var(--text);border-color:#2c4237}.panel-nav button[aria-pressed=true]{background:#253a2b;color:#e5fad0;border-color:#4b6e4e;box-shadow:0 1px 4px #0005;font-weight:650}.panel-nav .tab-icon{display:grid;place-items:center;height:18px;font-size:13px;line-height:1}.panel-nav .tab-label{font-size:9.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.panel-nav button.has-active::after{content:"";position:absolute;top:4px;right:5px;width:5px;height:5px;border-radius:50%;background:#4ade80;box-shadow:0 0 5px #4ade80b3}
      .panel-game-icon{width:16px;height:16px;object-fit:contain;image-rendering:pixelated;flex:none;vertical-align:middle}.panel-nav .tab-icon .panel-game-icon{width:17px;height:17px}.panel-card>summary .panel-game-icon{width:16px;height:16px}.hen-option-icon .panel-game-icon,.option-icon .panel-game-icon{width:18px;height:18px}.hen-food-icon{display:grid;place-items:center;width:24px;height:24px;flex:none}.hen-food-icon .panel-game-icon{width:22px;height:22px}#group-priorities .priority-tile-icon{display:inline-grid;place-items:center;width:16px;height:16px;flex:none}#group-priorities .priority-tile-icon .panel-game-icon{width:15px;height:15px}.delivery-section-head{display:inline-flex;align-items:center;gap:5px}.delivery-section-head .panel-game-icon{width:15px;height:15px}
      #panel-content{min-height:0;flex:1 1 auto;overflow:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:#4c6252 transparent;overscroll-behavior:contain;padding-right:3px}.toolbar{padding:0}
      .panel-card{background:var(--card);border:1px solid var(--line);border-radius:10px;margin:0 0 5px;padding:0 9px;transition:border-color .15s}.panel-card.card-on{border-color:#3d6346}.panel-card>summary{display:flex;align-items:center;gap:6px;min-height:33px;list-style:none;font-weight:650;color:#dce9db;cursor:pointer;user-select:none}.panel-card>summary::-webkit-details-marker{display:none}.panel-card>summary::after{content:'›';margin-left:4px;color:#8ba08b;font-size:17px;line-height:1;flex:none}.panel-card>summary:not(:has(.card-pill))::after{margin-left:auto}.panel-card[open]>summary{color:var(--accent);border-bottom:1px solid var(--line);margin-bottom:7px}.panel-card[open]>summary::after{transform:rotate(90deg)}.panel-card[open]{padding-bottom:8px}
      .card-pill{margin-left:auto;flex:none;min-height:19px;height:19px;padding:0 7px;border-radius:999px;font-size:9px;font-weight:700;letter-spacing:.4px;border:1px solid #593333;background:#2b1919;color:#f8b4b4;line-height:1}.card-pill:hover{border-color:#ef4444;background:#3d2020}.card-pill.on{border-color:#348249;background:#163822;color:#86efac}.card-pill.on:hover{border-color:#4ade80;background:#1d4a2d}
      label{display:block;color:#d0ded2;margin:7px 0;font-size:11px}label:has(>input[type=checkbox]){display:flex;align-items:center;gap:8px;cursor:pointer;line-height:1.45;min-height:25px}
      input[type=checkbox]{flex:none;appearance:none;width:16px;height:16px;border:1px solid #6d8174;border-radius:5px;background:#0c1916;margin:0;display:grid;place-items:center;cursor:pointer}input[type=checkbox]:checked{background:var(--accent);border-color:var(--accent)}input[type=checkbox]:checked::after{content:'✓';color:#18301a;font-size:12px;font-weight:900}
      select,input[type=number],input[type=text]{width:100%;min-height:32px;border:1px solid #40554a;border-radius:7px;background:#0f1d1a;color:var(--text);padding:6px 8px;margin-top:4px;outline:none}input:hover,select:hover{border-color:#718d72}
      :focus-visible{outline:2px solid var(--accent);outline-offset:2px}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.fields label{min-width:0}.fields input{width:100%}small{display:block;color:var(--muted);font-size:10px;line-height:1.55;margin:5px 0}p{margin:7px 0 0;overflow-wrap:anywhere}
      #status-wrap{flex-shrink:0;border:1px solid #3c5142;border-left:3px solid var(--accent);background:#15251d;border-radius:8px;margin:5px 0 0;padding:5px 8px}
      #status-head{display:flex;align-items:center;justify-content:space-between;gap:6px;cursor:pointer;user-select:none}.status-label{letter-spacing:1px;font-size:8.5px;font-weight:700;color:#a9ca8f}#status-log-meta{font-size:9px;color:var(--muted)}
      #status{margin:2px 0 0;padding:0;border:0;background:transparent;font-size:10.5px;line-height:1.35;max-height:46px;overflow:auto;scrollbar-width:thin;cursor:pointer}
      #status-log-panel{margin-top:6px;padding-top:5px;border-top:1px solid #2b4034}
      .status-log-tools{display:flex;align-items:center;gap:4px;margin-bottom:4px;font-size:9px;color:var(--muted)}.status-log-tools span{margin-right:auto}.status-log-tools button{min-height:20px;padding:1px 6px;font-size:9px}
      #status-log-list{max-height:130px;overflow-y:auto;scrollbar-width:thin;display:flex;flex-direction:column;gap:2px;font-size:9.5px;line-height:1.35}
      .status-log-row{display:flex;gap:5px;color:#cfe0d0}.status-log-time{color:#8fb28b;font-variant-numeric:tabular-nums;flex:none}
      :host([data-collapsed]) section{width:250px;padding:8px 10px}:host([data-collapsed]) #panel-controls,:host([data-collapsed]) #width-btn,:host([data-collapsed]) .brand-ver,:host([data-collapsed]) #status-head,:host([data-collapsed]) #status-log-panel{display:none}:host([data-collapsed]) #mini-toggle-btn{display:inline-grid;place-items:center}:host([data-collapsed]) #drag-handle{padding-bottom:0}:host([data-collapsed]) #status-wrap{margin:6px 0 0;padding:4px 7px}:host([data-collapsed]) #status{margin:0;max-height:none;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:10px;line-height:1.3}
      .cfg-btn-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:5px 0}.cfg-btn-grid button{min-height:28px;padding:4px 6px;font-size:10.5px}
      #cfg-json-box{width:100%;min-height:72px;resize:vertical;border:1px solid #40554a;border-radius:7px;background:#0f1d1a;color:var(--text);padding:6px 8px;margin-top:5px;font:10px/1.35 ui-monospace,Consolas,monospace;outline:none}
      #cfg-reset{width:100%;margin-top:6px;min-height:28px;font-size:10.5px;color:#fca5a5;background:#2a1919;border-color:#5a3333}#cfg-reset.confirming{background:#7f1d1d;border-color:#ef4444;color:#fff;font-weight:700}
      .toggles label{padding:6px 8px!important;border:1px solid var(--line);border-radius:7px;background:#10201b}.toggles label:has(input:checked){border-color:#64835a;background:#253b28}.toggles button{min-height:28px;border-radius:6px}
      #power-skills-list{display:grid;grid-template-columns:1fr 1fr;gap:6px}#power-skills-list label{padding:5px;border:1px solid var(--line);border-radius:7px}.item-picker{border:1px solid #40554a;background:#0f1d1a;border-radius:8px;margin:5px 0}.item-picker>summary{padding:7px 9px;font-size:11px;cursor:pointer;list-style:none}.item-current{display:inline-flex;gap:8px;align-items:center;vertical-align:middle}.item-options{display:flex;flex-direction:column;gap:4px;padding:5px;max-height:min(220px,32vh);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}.item-options button{display:flex;gap:8px;align-items:center;text-align:left;font-size:11px;background:#13241c}.item-options button[aria-pressed=true]{border-color:var(--accent);background:#2d4528;color:#e8ffd4}.item-picker img,.item-no-icon{width:24px;height:24px;object-fit:contain;image-rendering:pixelated;flex:none}.item-no-icon{display:inline-grid;place-items:center;color:var(--muted)}
      #apply-map-view{width:100%;margin-top:5px}#crop-seed-status,#fruit-seed-status{font-size:10px;color:#b5caa5}
      @media(max-height:800px){section{padding:10px;width:308px;border-radius:13px}:host([data-wide]) section{width:388px}:host([data-collapsed]) section{width:250px;padding:8px 10px}.panel-card>summary{min-height:33px}.brand-icon{width:26px;height:26px}#drag-handle{padding-bottom:6px}#status{max-height:44px}.panel-nav{margin-top:6px}}
      .hen-schedule{border:1px solid #4a6045;background:#233523;border-radius:9px;padding:9px 10px;margin-bottom:10px}.hen-eyebrow{font-size:9px;letter-spacing:1px;font-weight:700;color:var(--accent)}.hen-schedule #hen-timing-status{color:#e0ead4;font-size:11px;margin:4px 0 0}
      .hen-block{background:#101e1a;border:1px solid #2e4337;border-radius:9px;padding:9px;margin-top:8px}#hen-settings .hen-option{display:flex;gap:8px;align-items:center;margin:0;min-height:34px}.hen-option-icon{display:grid;place-items:center;width:29px;height:29px;flex:none;background:#23362a;border-radius:8px;font-size:18px;color:var(--accent)}.hen-option-copy{flex:1;min-width:0}.hen-option-copy b{font-size:12px;font-weight:600}.hen-option-copy small{font-size:10px;margin:2px 0 0;color:#9caf9e}
      #hen-settings .hen-option>input{appearance:none;width:30px;height:18px;border-radius:12px;background:#2d3d35;position:relative;border:1px solid #52675a;display:block}#hen-settings .hen-option>input::after{content:'';position:absolute;width:12px;height:12px;left:2px;top:2px;border-radius:50%;background:#aec0b1}#hen-settings .hen-option>input:checked{background:var(--accent);border-color:var(--accent)}#hen-settings .hen-option>input:checked::after{left:14px;background:#21351d}
      .hen-food-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:10px}#hen-settings .hen-food{position:relative;display:flex;align-items:center;gap:6px;padding:9px 5px;border:1px solid #34483b;border-radius:8px;margin:0;min-width:0;background:#15231c;min-height:60px}#hen-settings .hen-food:has(input:checked){border-color:#638350;background:#253922}.hen-food>input{position:absolute;right:4px;top:4px;width:12px;height:12px;border-radius:4px}.hen-food>input:checked::after{font-size:10px}.hen-food-icon{font-size:20px;flex:none}.hen-food b{font-size:10px;font-weight:600;white-space:nowrap}.hen-food small{font-size:9px;margin:1px 0 0}.hen-note{font-size:9px;color:#a4b7a3;line-height:1.5;margin:8px 0 0}#hen-settings .hen-block:has(#hen-feed:not(:checked)) .hen-food-grid{opacity:.5}
      .option-card{display:flex!important;align-items:center;gap:8px!important;background:#101e1a;border:1px solid #2e4337;border-radius:8px;padding:6px 8px;margin:5px 0!important;min-height:44px!important}.option-icon{display:grid;place-items:center;width:26px;height:26px;flex:none;background:#23362a;border-radius:7px;font-size:15px;color:var(--accent)}.option-copy{flex:1;min-width:0}.option-copy b{display:block;font-size:11px;font-weight:600}.option-copy small{font-size:9.5px;margin:1px 0 0;color:#9caf9e}
      .option-card>input[type=checkbox]{appearance:none;width:30px;height:18px;border-radius:12px;background:#2d3d35;position:relative;border:1px solid #52675a;display:block}.option-card>input[type=checkbox]::after{content:'';position:absolute;width:12px;height:12px;left:2px;top:2px;border-radius:50%;background:#aec0b1}.option-card>input[type=checkbox]:checked{background:var(--accent);border-color:var(--accent)}.option-card>input[type=checkbox]:checked::after{left:14px;background:#21351d}
      .fields{gap:7px}.fields>label,.field-card{background:#101e1a;border:1px solid #2e4337;border-radius:9px;padding:9px;margin:4px 0;color:#b7c9b8;font-size:10px}.fields input{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;min-height:36px;margin-top:7px}.fields input:focus{border-color:var(--accent)}
      .seed-block{background:#101e1a;border:1px solid #2e4337;border-radius:9px;padding:9px;margin:8px 0}.block-caption{display:block;font-size:9px;font-weight:700;letter-spacing:1px;color:#b4cd9c;margin-bottom:7px}.seed-block .seed-priority-row{gap:5px;position:relative}.seed-block .seed-priority-cell .item-picker{position:static;margin:0}.seed-block .seed-priority-cell .seed-short-name{font-size:9px;line-height:1.15;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.seed-block .seed-priority-cell>label{color:#b4cd9c;font-size:10px}.seed-block .seed-priority-cell .item-options{position:absolute;top:calc(100% + 4px);left:0;right:0;z-index:30;background:#0d1916;border:1px solid #527348;border-radius:10px;box-shadow:0 12px 28px #000b;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:6px;max-height:240px;overflow-y:auto}.seed-block .seed-priority-cell .item-options button{min-width:0;min-height:56px;padding:5px 3px;border-radius:7px;border-color:#2b3f33;background:#14241d;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:9px;line-height:1.15;text-align:center;overflow-wrap:anywhere}.seed-block .seed-priority-cell .item-options button:hover{border-color:#7c9c6e;background:#1e3529}.seed-block .seed-priority-cell .item-options button img{width:24px;height:24px}
      .info-banner{border:1px solid #4a6045;background:#233523;border-radius:8px;padding:8px 10px!important;color:#d9e7cc!important;margin:8px 0!important;font-size:10px!important;line-height:1.5}#power-skills-list label{background:#101e1a;padding:7px 8px;min-height:46px;align-items:flex-start;gap:6px}#power-skills-list label:has(input:checked){background:#253922;border-color:#638350}#power-skills-list label.ps-locked{opacity:.48;cursor:not-allowed;border-style:dashed}.ps-info{display:flex;flex-direction:column;min-width:0;line-height:1.25;gap:2px}.ps-name{font-size:11px;font-weight:600;color:#e5f0da}.ps-meta{font-size:9.5px;color:#9caf9e;font-variant-numeric:tabular-nums}.ps-meta.ready{color:#86efac;font-weight:600}.ps-meta.cd{color:#fcd34d}
      #apply-map-view{min-height:36px;background:#2c422c;color:#dff2d0;border-color:#5f7f51}
      .priority-tools{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0;color:var(--muted);font-size:11px}
      .priority-tools button{font-size:10px;padding:5px 8px;min-height:30px}
      #group-priorities{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;max-height:min(340px,46vh);overflow-y:auto;overscroll-behavior:contain;padding:2px 4px 4px 2px;scrollbar-width:thin}
      #group-priorities .priority-tile{position:relative;display:flex;flex-direction:column;gap:5px;padding:7px 8px;border:1px solid #486b49;border-left:4px solid var(--accent);border-radius:9px;background:linear-gradient(160deg,#182c21,#101f19);box-shadow:inset 0 1px 0 #ffffff12,0 2px 6px #0004;cursor:grab;user-select:none;transition:transform .12s,border-color .12s,box-shadow .12s,opacity .12s}
      #group-priorities .priority-tile::after{content:'';position:absolute;right:-3px;top:50%;width:5px;height:14px;transform:translateY(-50%);border-radius:0 4px 4px 0;background:#294132;border:1px solid #486b49;border-left:0;pointer-events:none}
      #group-priorities .priority-tile:hover{border-color:#7ca871;box-shadow:inset 0 1px 0 #ffffff1a,0 4px 10px #0006}
      #group-priorities .priority-tile:active{cursor:grabbing}
      #group-priorities .priority-tile[hidden]{display:none}
      #group-priorities .priority-tile.priority-off{opacity:.56;border-color:#2d3d36;border-left-color:#4d5f56;background:#0e1916}
      #group-priorities .priority-tile.priority-off::after{background:#182420;border-color:#2d3d36}
      #group-priorities .priority-tile.priority-dragging{opacity:.35;transform:scale(.96)}
      #group-priorities .priority-tile.priority-drop-target{outline:2px dashed var(--accent);outline-offset:1px;border-color:var(--accent);background:#223c26;transform:translateY(-1px)}
      #group-priorities .priority-tile-head{display:flex;align-items:center;justify-content:space-between;gap:4px}
      #group-priorities .priority-tile-meta{display:flex;align-items:center;gap:4px;min-width:0}
      #group-priorities .priority-rank{display:inline-grid;place-items:center;min-width:22px;height:18px;padding:0 4px;border-radius:5px;background:#0b1512;border:1px solid #3c5443;color:#b8d994;font-size:10px;font-weight:700;font-variant-numeric:tabular-nums}
      #group-priorities .priority-grip{color:#78927e;font-size:11px;letter-spacing:-1px;line-height:1}
      #group-priorities .priority-tile-body{display:flex;align-items:center;gap:5px;min-width:0;font-size:11px;font-weight:600;color:#e5f0e2;line-height:1.2}
      #group-priorities .priority-tile-icon{font-size:13px;flex:none}
      #group-priorities .priority-tile-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .brand-icon img{width:24px;height:24px;object-fit:cover;object-position:center top;image-rendering:pixelated;pointer-events:none}
      .flower-choices{display:grid;grid-template-columns:1fr 1fr;gap:6px;position:relative;margin:8px 0}
      .flower-choices>.field-card{min-width:0;margin:0;padding:7px}
      .flower-choices .item-picker{position:static;margin-bottom:0}
      .flower-choices summary{min-height:72px;display:flex;align-items:center;justify-content:center;text-align:center;padding:5px}
      .flower-choices .item-current{display:flex;flex-direction:column;gap:5px;font-size:11px;overflow-wrap:anywhere}
      .flower-choices .item-options{position:absolute;left:0;right:0;z-index:30;background:#0d1916;border:1px solid #527348;border-radius:10px;box-shadow:0 12px 28px #000b;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:6px;max-height:240px;overflow-y:auto}
      .flower-choices .item-options button{flex-direction:column;justify-content:center;text-align:center;min-width:0;font-size:9px;line-height:1.15;min-height:58px;padding:5px 3px;gap:3px;border-radius:7px;border-color:#2b3f33;background:#14241d;overflow-wrap:anywhere}
      .flower-choices .item-options button:hover{border-color:#7c9c6e;background:#1e3529}
      .feature-switch{display:flex!important;align-items:center;justify-content:space-between;gap:8px;background:#101e1a;border:1px solid #4a2a2a;border-radius:8px;padding:6px 9px;margin:4px 0 6px!important;cursor:pointer;font-size:11px;font-weight:600;color:#fca5a5;transition:border-color .15s,background .15s,color .15s}
      .feature-switch:has(input:checked){border-color:#2d6a3e;background:#142b1d;color:#bbf7d0}
      .feature-switch>input[type=checkbox]{appearance:none;width:36px;height:20px;border-radius:12px;background:#991b1b;border:1px solid #ef4444;position:relative;flex:none;cursor:pointer;margin:0;transition:background .15s,border-color .15s}
      .feature-switch>input[type=checkbox]::after{content:'';position:absolute;width:14px;height:14px;left:2px;top:2px;border-radius:50%;background:#fee2e2;transition:left .15s,background .15s}
      .feature-switch>input[type=checkbox]:checked{background:#16a34a;border-color:#22c55e}
      .feature-switch>input[type=checkbox]:checked::after{left:18px;background:#fff}
      #group-priorities .priority-tile input[type=checkbox]{appearance:none;width:28px;height:16px;border-radius:12px;background:#991b1b;border:1px solid #ef4444;position:relative;flex:none;margin:0;cursor:pointer;transition:background .15s,border-color .15s}
      #group-priorities .priority-tile input[type=checkbox]::after{content:'';position:absolute;width:10px;height:10px;left:2px;top:2px;border-radius:50%;background:#fee2e2;transition:left .15s}
      #group-priorities .priority-tile input[type=checkbox]:checked{background:#16a34a;border-color:#22c55e}
      #group-priorities .priority-tile input[type=checkbox]:checked::after{left:14px;background:#fff}
      .social-mode-row{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0}
      .social-toggle{display:flex!important;align-items:flex-start!important;gap:6px!important;margin:0!important;padding:7px!important;border:1px solid #30413d;border-radius:8px;background:#101e1a;line-height:1.15;cursor:pointer;min-height:46px!important}
      .social-toggle:has(input:checked){border-color:#5b8252;background:#182d1f}
      .social-toggle input{margin:2px 0 0!important;flex:none}
      .social-toggle b{display:block;font-size:11px;color:#e6f2e2}
      .social-toggle small{display:block;color:var(--muted);font-size:9px;margin:3px 0 0;line-height:1.25}
      .social-limit-card{display:flex!important;align-items:center;justify-content:space-between;gap:10px;margin:6px 0;padding:7px 9px}
      .social-limit-card input{width:76px;flex:none;margin-top:0;min-height:28px;font-size:12px;text-align:center;font-variant-numeric:tabular-nums}
      .social-list-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px}
      .social-list-title{display:flex;flex-direction:column;gap:1px;min-width:0}
      .social-list-title>span{font-size:10px;font-weight:700;letter-spacing:.6px;color:#b4cd9c;text-transform:uppercase}
      #social-list-meta{font-size:9px;color:#95b38c;margin:0;font-variant-numeric:tabular-nums}
      #social-add-farm{padding:4px 8px;min-height:26px;font-size:10px;background:#1e3528;border-color:#4b6b4d;color:#d9f2c7;flex:none}
      .social-col-head{display:flex;align-items:center;gap:4px;padding:0 2px 4px;border-bottom:1px solid #263831;margin-bottom:4px;font-size:9px;color:#8fa695}
      .social-col-id{flex:1;min-width:0;padding-left:26px}
      .social-col-btn{flex:none;width:36px;height:22px;min-height:22px;padding:0;font-size:11px;border-radius:6px;background:#14241d;border-color:#354e3c;line-height:1}
      .social-col-pad{flex:none;width:26px}
      #social-farm-rows{max-height:min(215px,34vh);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding-right:2px}
      .social-farm-row{display:flex;align-items:center;gap:4px;margin:4px 0;transition:opacity .12s}
      .social-row-idx{flex:none;width:22px;text-align:center;font-size:9px;font-weight:700;color:#a6bf91;font-variant-numeric:tabular-nums;user-select:none}
      .social-farm-row.is-muted{opacity:.5}
      .social-farm-row.is-muted .social-row-idx{color:#7c8f83}
      .social-farm-row.is-over-limit{opacity:.68}
      .social-farm-row.is-over-limit .social-row-idx{color:#eab308}
      .social-farm-row.is-invalid input[type=text]{border-color:#ef4444}
      .social-farm-row.is-invalid .social-row-idx{color:#f87171}
      .social-farm-row input[type=text]{flex:1;min-width:0;margin-top:0;height:30px;min-height:30px;padding:4px 6px;font-size:11px;font-variant-numeric:tabular-nums}
      .social-farm-flag{display:inline-flex!important;align-items:center;justify-content:center;gap:2px!important;flex:none;width:36px;margin:0!important;padding:0 2px;height:30px;min-height:30px!important;border:1px solid #30413d;border-radius:7px;background:#101c19;font-size:11px;user-select:none}
      .social-farm-flag:has(input:checked){border-color:#5b8252;background:#1d3321}
      .social-farm-flag input[type=checkbox]{width:12px;height:12px;border-radius:3px}
      .social-farm-flag input[type=checkbox]:checked::after{font-size:9px}
      #social-settings:has(#social-help:not(:checked)) .social-farm-flag[data-role=help],#social-settings:has(#social-help:not(:checked)) .social-col-btn[data-role=help]{opacity:.35;pointer-events:none}
      #social-settings:has(#social-cheer:not(:checked)) .social-farm-flag[data-role=cheer],#social-settings:has(#social-cheer:not(:checked)) .social-col-btn[data-role=cheer]{opacity:.35;pointer-events:none}
      .social-farm-row button{flex:none;width:26px;height:30px;min-height:30px;padding:0;color:#fca5a5;background:#2d1d1d;border-color:#5a3333;font-size:14px;line-height:1}
      .social-farm-row button:hover{background:#452626;border-color:#ef4444}
      #social-again{width:100%;margin-top:6px;min-height:34px;background:#243827;border-color:#527348;color:#dff2d0;font-weight:600}
      .salt-mode-row{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:5px 0}
      .salt-toggle{display:flex;align-items:flex-start;gap:6px;margin:0!important;padding:5px 7px!important;border:1px solid #456947;border-radius:8px;background:#13281d;line-height:1.15}
      .salt-toggle input{margin:2px 0 0!important;flex:none}.salt-toggle b{display:block;font-size:11px}.salt-toggle small{display:block;color:var(--muted);font-size:9px;margin-top:3px}
      .salt-plan-heading{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:11px}.salt-plan-heading span{font-size:9px;color:var(--muted)}
      .delivery-reward-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:5px 0}
      .delivery-reward-row .salt-toggle{align-items:center;padding:4px 6px!important;gap:5px}
      .delivery-reward-row .salt-toggle input{margin:0!important}.delivery-reward-row .salt-toggle small{margin-top:1px}
      .delivery-npc-details{border:1px solid var(--line);border-radius:8px;background:#101f1b;padding:0 8px;margin:5px 0}
      .delivery-npc-details>summary{display:flex;align-items:center;justify-content:space-between;min-height:28px;cursor:pointer;font-size:11px;font-weight:600;color:#dce9db;list-style:none}
      .delivery-npc-details>summary::-webkit-details-marker{display:none}
      .delivery-npc-group{margin:6px 0 8px}.delivery-npc-head{display:flex;justify-content:space-between;align-items:center;font-size:10px;color:var(--muted);margin-bottom:4px}
      .delivery-npc-head button{min-height:20px;padding:1px 6px;font-size:9px}
      .delivery-npc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
      .delivery-npc-grid label{margin:0;padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:#0d1916;font-size:10px;min-height:24px;text-transform:capitalize}
      .delivery-filter-bar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin-top:6px}
      .delivery-filter-bar button{min-height:22px;padding:2px 3px;font-size:9px;border-radius:6px;background:#0d1916;color:var(--muted);border:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .delivery-filter-bar button.active{background:#233d24;color:#eef5e9;border-color:#5b8a4e;font-weight:700}
      .delivery-orders-list{display:flex;flex-direction:column;gap:8px;max-height:440px;overflow:auto;scrollbar-width:thin;margin-top:6px;padding-right:2px}
      .delivery-section{display:flex;flex-direction:column;gap:5px}
      .delivery-section-row{display:flex;align-items:center;gap:5px}
      .delivery-section-head{display:inline-flex;align-items:center;gap:4px;align-self:flex-start;padding:2px 8px;border-radius:6px;background:#1a2d24;border:1px solid #3c5947;color:#eef5e9;font-size:10px;font-weight:700}
      .delivery-section-medal{width:15px;height:15px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-board-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
      .delivery-card{position:relative;display:flex;flex-direction:column;border:1.5px solid #354e41;border-radius:7px;background:#13241d;overflow:hidden;min-width:0;cursor:pointer;padding:0;transition:border-color .12s,background .12s,box-shadow .12s}
      .delivery-card:hover{border-color:#74a85d;background:#172d24}
      .delivery-card.done{border-color:#2e5b36}.delivery-card.ready{border-color:#c68a24}.delivery-card.skip{border-color:#4d312e}
      .delivery-card.selected{border-color:#f3d27a;background:#1c3127;box-shadow:0 0 0 1px #f3d27a66,inset 0 0 0 1px #f3d27a44}
      .delivery-sel-corner{position:absolute;width:6px;height:6px;pointer-events:none;z-index:3;border-color:#f3d27a;border-style:solid;border-width:0}
      .delivery-sel-corner.tl{top:1px;left:1px;border-top-width:2px;border-left-width:2px}
      .delivery-sel-corner.tr{top:1px;right:1px;border-top-width:2px;border-right-width:2px}
      .delivery-sel-corner.bl{bottom:1px;left:1px;border-bottom-width:2px;border-left-width:2px}
      .delivery-sel-corner.br{bottom:1px;right:1px;border-bottom-width:2px;border-right-width:2px}
      .delivery-card-top{display:flex;align-items:center;justify-content:space-between;gap:2px;min-height:15px;padding:2px 3px 0}
      .delivery-profit{font-size:8.5px;line-height:1.15;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:calc(100% - 14px);padding:1px 3px;border-radius:3px;flex:none}
      .delivery-profit.pos{background:#1b3320;color:#9de87b}.delivery-profit.neg{background:#38201e;color:#f59e8b}.delivery-profit.ticket{background:#2f2a19;color:#f3d27a}
      .delivery-card-heart{width:13px;height:13px;object-fit:contain;image-rendering:pixelated;flex:none;margin-left:auto}
      .delivery-card-stage{display:flex;align-items:center;justify-content:space-between;gap:2px;padding:2px 3px 5px;min-height:36px;flex:1}
      .delivery-npc-avatar{width:28px;height:28px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-card-items{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:3px;flex:1;min-width:0}
      .delivery-card-item{position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:20px;min-height:20px;padding:1px;border-radius:4px;background:#0d1a15;border:1px solid #263d34;color:#dce9db;font-size:8px;font-weight:700;font-variant-numeric:tabular-nums;max-width:100%}
      .delivery-card-item.short{background:#311e1d;border-color:#8c3d38;color:#f5b7a5}
      .delivery-card-item.text-only{padding:1px 3px;min-width:0}
      .delivery-card-item img{width:18px;height:18px;object-fit:contain;image-rendering:pixelated;display:block;flex:none}
      .delivery-item-qty{position:absolute;right:-2px;bottom:-3px;padding:0 2px;border-radius:3px;background:#0a1512eb;border:1px solid #2c4439;color:#eef5e9;font-size:7.5px;line-height:1.15;font-weight:700;font-variant-numeric:tabular-nums;pointer-events:none;white-space:nowrap}
      .delivery-card-item.short .delivery-item-qty{background:#4a1f1deb;border-color:#8c3d38;color:#ffd0c4}
      .delivery-card-bar{display:flex;align-items:center;justify-content:center;gap:3px;margin-top:auto;min-height:20px;padding:2px 3px;font-size:9.5px;font-weight:700;font-variant-numeric:tabular-nums;text-align:center;line-height:1.1;white-space:nowrap}
      .delivery-card-bar img{width:13px;height:13px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-card-bar.done{background:#2d7a36;color:#ecfdf5}
      .delivery-card-bar.ready{background:#d99018;color:#1b1204}
      .delivery-card-bar.skip{background:#34201f;color:#e7b5a8;border-top:1px solid #4d312e}
      .delivery-detail-panel{margin-top:6px;padding:8px;border:1px solid #527358;border-radius:9px;background:#12221d;display:flex;flex-direction:column;gap:6px;box-shadow:0 4px 12px #0004}
      .delivery-detail-head{display:flex;align-items:center;gap:7px}
      .delivery-detail-avatar{width:36px;height:36px;object-fit:contain;image-rendering:pixelated;flex:none;background:#0d1916;border:1px solid #2c4439;border-radius:6px;padding:2px}
      .delivery-detail-title{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
      .delivery-detail-npc{font-size:12px;font-weight:700;color:#eef5e9;text-transform:capitalize;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .delivery-detail-reward{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:700;color:#f3d27a}
      .delivery-detail-reward img{width:14px;height:14px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-detail-close{width:22px;height:22px;min-height:22px;padding:0;margin-left:auto;font-size:13px;line-height:1;flex:none}
      .delivery-detail-items{display:flex;flex-wrap:wrap;gap:4px}
      .delivery-detail-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:5px;background:#0d1a15;border:1px solid #2a4337;color:#dce9db;font-size:10px;font-variant-numeric:tabular-nums}
      .delivery-detail-chip.short{background:#311e1d;border-color:#8c3d38;color:#f5b7a5}
      .delivery-detail-chip img{width:16px;height:16px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-detail-meta{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px;font-size:10px;color:var(--muted)}
      .delivery-detail-status{padding:1px 6px;border-radius:4px;font-weight:700;font-size:9.5px}
      .delivery-detail-status.done{background:#1b3b22;color:#86efac}
      .delivery-detail-status.ready{background:#3d2f14;color:#f7d58b}
      .delivery-detail-status.skip{background:#3a2120;color:#f5b7a5}
      .delivery-detail-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
      .delivery-detail-actions button{min-height:26px;padding:3px 5px;font-size:10px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .delivery-detail-actions button.primary{background:var(--accent);border-color:var(--accent);color:#182813}
      .delivery-detail-actions button.warn{background:#3b2b18;border-color:#7d5a28;color:#f7d58b}
      .delivery-detail-actions button.npc-off{background:#362221;border-color:#6e3d39;color:#f5b7a5}
      .delivery-price-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:5px 0;padding:4px 7px;border:1px solid var(--line);border-radius:7px;background:#0d1916;font-size:10px;color:var(--muted)}
      .delivery-price-bar button{flex:none;min-height:24px;padding:2px 7px;font-size:10px}
      :host([data-wide]) .delivery-board-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}
      :host([data-wide]) .delivery-orders-list{max-height:520px;gap:6px}
      :host([data-wide]) .delivery-npc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
      #delivery-blacklist{width:100%;min-height:46px;resize:vertical;border:1px solid #40554a;border-radius:7px;background:#0f1d1a;color:var(--text);padding:6px 8px;margin-top:4px;font:inherit;outline:none}
      .seed-priority-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;position:relative;margin:5px 0}
      .season-preset-bar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:6px 0 4px}
      .season-preset-bar button{position:relative;min-height:24px;padding:2px 3px;font-size:9px;border-radius:6px;background:#0d1916;color:var(--muted);border:1px solid var(--line);white-space:nowrap}
      .season-preset-bar button.active{background:#233d24;color:#eef5e9;border-color:#74a85d;font-weight:700}
      .season-preset-bar button.live::after{content:"";position:absolute;top:2px;right:3px;width:5px;height:5px;border-radius:50%;background:#b4e181}
      .seed-priority-cell{min-width:0}.seed-priority-cell>label{text-align:center;margin:0 0 3px}
      .seed-priority-cell .item-picker{position:static;margin:0}
      .seed-priority-cell .item-picker>summary{display:flex;justify-content:center;align-items:center;box-sizing:border-box;padding:4px 3px;list-style:none;border-radius:6px;background:#102019}
      .seed-priority-cell .item-picker>summary::marker{content:""}.seed-priority-cell .item-picker>summary::-webkit-details-marker{display:none}
      .seed-priority-cell .item-picker>summary:hover{background:#263d2b}.seed-priority-cell .item-picker[open]>summary{background:#2b432b;outline:1px solid #b4e181}
      .seed-priority-cell .item-current{display:flex;flex-direction:column;justify-content:center;gap:3px;width:100%;min-width:0;font-size:10px;line-height:13px;overflow-wrap:normal}
      .seed-priority-cell .item-current img,.seed-priority-cell .item-current .item-no-icon{width:24px;height:24px;flex:none}
      .seed-priority-cell .item-current img{object-fit:contain;image-rendering:pixelated}
      .seed-priority-cell .item-current .item-no-icon{display:flex;align-items:center;justify-content:center;font-size:20px}
      .seed-priority-cell .seed-short-name{display:block;width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center}
      .seed-count{display:inline-block;border-radius:4px;padding:1px 5px;background:#263d2b;color:#cbe7b3;font-size:10px;line-height:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
      .seed-count.empty{color:#e6b1a5;background:#412b27}
      .item-options .seed-count,.fertilizer-picker .item-current .seed-count{margin-left:auto}.fertilizer-picker .item-current{width:100%}
      .seed-block .seed-priority-cell .item-picker>summary{height:80px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker{margin-top:4px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker>summary{height:28px;padding:2px 4px;border:1px solid #2e4337;border-radius:6px;background:#0d1916}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-current{flex-direction:row;align-items:center;justify-content:center;gap:3px;font-size:9.5px;line-height:1}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-current img,.seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-current .item-no-icon{width:14px;height:14px;font-size:10px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-current>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-options{grid-template-columns:1fr;gap:3px;padding:5px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-options button{flex-direction:row;justify-content:flex-start;text-align:left;min-height:30px;padding:4px 8px;gap:7px;font-size:10.5px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-options button img{width:18px;height:18px}
      #flower-plan,#ferm-plan,#fish-salt-plan,[id$="-plan-grid"]{position:relative}
      #flower-plan input[type=number],#ferm-plan input[type=number],#fish-salt-plan input[type=number],[id$="-plan-grid"] input[type=number]{text-align:center;padding:4px 2px;min-height:28px;font-size:11px;margin-top:0;font-variant-numeric:tabular-nums;-moz-appearance:textfield}
      #flower-plan input[type=number]::-webkit-outer-spin-button,#flower-plan input[type=number]::-webkit-inner-spin-button,#ferm-plan input[type=number]::-webkit-outer-spin-button,#ferm-plan input[type=number]::-webkit-inner-spin-button,#fish-salt-plan input[type=number]::-webkit-outer-spin-button,#fish-salt-plan input[type=number]::-webkit-inner-spin-button,[id$="-plan-grid"] input[type=number]::-webkit-outer-spin-button,[id$="-plan-grid"] input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
      .flower-target-picker,[id$="-plan-grid"] .item-picker{margin:0}
      .flower-target-picker>summary,[id$="-plan-grid"] .item-picker>summary{padding:4px 3px;height:62px;box-sizing:border-box}
      [id$="-plan-grid"] .item-picker>summary{font-size:9px;line-height:1.15;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden}
      .flower-target-picker .item-current{display:flex;flex-direction:column;gap:3px;text-align:center;font-size:9px;line-height:1.15;width:100%}
      .flower-target-picker .item-current>span:first-child,.flower-target-picker .item-options button>span:first-child{font-size:20px}
      .flower-target-picker .item-current>span:last-child{width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      [id$="-plan-grid"] .item-current{display:flex;flex-direction:column;gap:3px;align-items:center;width:100%;overflow-wrap:anywhere}
      .flower-target-picker img,.salt-fish-picker img,[id$="-plan-grid"] .item-picker img,.salt-fish-picker .item-options button img{width:24px;height:24px;object-fit:contain;image-rendering:pixelated;flex-shrink:0}
      .flower-target-picker .item-options,.salt-fish-picker .item-options,[id$="-plan-grid"] .item-options{position:absolute;left:0;right:0;z-index:30;background:#0d1916;border:1px solid #527348;border-radius:10px;box-shadow:0 12px 28px #000b;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:6px;max-height:240px;overflow-y:auto}
      .flower-target-picker .item-options{top:68px}[id$="-plan-grid"] .item-options{top:calc(100% + 4px)}
      .flower-target-picker .item-options button,.salt-fish-picker .item-options button,[id$="-plan-grid"] .item-options button{min-width:0;min-height:56px;padding:5px 3px;border-radius:7px;border-color:#2b3f33;background:#14241d;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:9px;line-height:1.15;text-align:center;overflow-wrap:anywhere}
      .flower-target-picker .item-options button:hover,.salt-fish-picker .item-options button:hover,[id$="-plan-grid"] .item-options button:hover{border-color:#7c9c6e;background:#1e3529}
      .item-picker.open-up>.item-options{top:auto!important;bottom:calc(100% + 4px)!important}
      :host([data-wide]) #speed-settings .fields{grid-template-columns:repeat(3,minmax(0,1fr))}
      :host([data-wide]) #group-priorities{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
      :host([data-wide]) #hen-settings .hen-food{min-height:48px;padding:6px 7px}
      .pet-food-tools{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.pet-food-tools button{flex:1 1 0;min-width:48px;min-height:26px;font-size:10px;padding:4px 6px}
      .pet-list{display:grid;gap:4px;margin-top:6px}
      .pet-card{padding:6px 8px;border:1px solid #2b3f33;border-radius:7px;background:#111f19;font-size:10px;display:grid;gap:3px}
      .pet-card-head{display:flex;justify-content:space-between;gap:6px;font-weight:700;color:#e3efd7}
      .pet-card-meta{color:#9ab69c;font-size:9px}
      .pet-card-reqs{display:flex;flex-wrap:wrap;gap:4px}
      .pet-req-chip{padding:1px 5px;border-radius:4px;background:#1a2d23;border:1px solid #2e4537;font-size:9px;color:#cde0c0}
      .pet-req-chip.fed{border-color:#537a49;background:#1f3520;color:#b8e6a3}
      .pet-req-chip.missing{border-color:#7a5a3a;color:#f0c48d}
      #pet-food-search,#priority-search{margin:6px 0;min-height:28px;font-size:11px;padding:4px 8px}
      .pet-food-list{display:grid;grid-template-columns:1fr;gap:4px;max-height:220px;overflow-y:auto;padding-right:3px;scrollbar-width:thin}
      .pet-food-list label{margin:0;padding:4px 6px;border:1px solid #2b3f33;border-radius:6px;background:#13231c;font-size:10px;min-height:28px;line-height:1.2;gap:6px}
      .pet-food-list label:has(input:checked){border-color:#638350;background:#233720}
      .pet-food-icon{width:18px;height:18px;object-fit:contain;image-rendering:pixelated;flex:none}
      .pet-food-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pet-food-tag{flex:none;font-size:8px;font-weight:700;padding:1px 4px;border-radius:4px;background:#23362a;color:#a9ca8f;letter-spacing:.3px}
      @media(prefers-reduced-motion:no-preference){button{transition:background .12s,border-color .12s}}
    </style>
    <section>
      <div id="drag-handle" title="Giữ và kéo để di chuyển bảng">
        <div class="brand"><span class="brand-icon"><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAYAAABw4pVUAAAAAXNSR0IArs4c6QAACCVJREFUeJztnFtoFFccxr9ttRoUikqzxWa95lKEpO5DaRpjYiGpIrOiQaVC6wWrGAiapgkpVvsihoZIGkWwKFJaWyi2tDa7D9oGtGkJeYskVKK5VTfddi0xFsQLFacPu2ecmT0zOzs7M2dme36wZObMzNkz55vv/M9lNgCHw+FwOBwOh8PhcDgc9+BjXQA9Lh7YKOodX3f8gqvLbwbX3VA6EWjkkjCuuZFToVIRAJYuW246j1wQhskNjIyMKPZ7muqyFoOwvKEDSN7XwoULcWdqCgAQWLQo67ydYAbLL4/H4yIAlLaeAgDc++aYVVmLAHyxWEwhihdg5hAiBsHv9yvOGTvZYjr/pEsAmVPmzJljOj8neYZ1AexAJmbGHQTWMBEkHo8r9tXusAK5KLFYzPL87YKVQ3Sf3GyaKzvycRLmTZaVsYOG10RhLghHiasEsetpHjvZ4png7ipBOC4SxGttvV24RhBOAiZTJ0Pt9dJ0STwex1B7PXUeSzbiVqDnJto1XnKfow65eGCjSKbXh9rr055vRUV6SQzAQYfI1zmWLluOifExQ9dlWqFeE0CNow5Ri0BcUtP5XVqBdpwbxI5zg4a+J5Nz3YbjQZ1UvBVrH7mIo4JoiaCebPw/4+h6iHq9fGJ8TOpt+f1+9DTVUUVbM2OFtH3l8bW030M73yvLu446ZN3xC76J8TGQj5x4PI6azu+cLI5hqkqC4vtVr4tfbquzfQqGyVMjiiLu37+PWCyGnqY6kbgESDhFq6f0b81uAIAgCCnHXlyQ6qzP3ymTtjN1SPX6nSIACJs240xXV8rxPY2NaNkjWF5/zASZjEbx8NEjEj9SlnPTiaLm3R0HFPtyMQDzgvx5c1LznBu/9Vhef8xecigIBDA6Okp2fZCJohfkZ/acxdqu71PS/5oSJJeoxVje0AEcv2C6rCvKCnFtcFRz30qYz2XJFqgUT5vWtAkAXGrcpHlMLYYVXBscxYqyQgD2igEwbLIAqJst6TDZ0Gu6jELe0yoqKsroOlZNFlOHFAQCmD1rljpZusl4PK7rlHQQMbIZ5+xpbMwoPVuYOoQwGY3i5q1bKaeRDdKsGXULETEphA8AKisrzRUWQEXNXqksfT2nba0zpm8uEgoCAYUg/3zV8dqzz/kwd0szgETF+v3+jNxi9eh/SdEyAEBfj6XZpuAKhwBAdXFQBIDy/Dys/uAgZvacBQBJlEzf3ZK7A8jOIVUlQfFV/2wAQG0wUQ67Rv7Me1lINE3izzcGpIRfPm6Txhvkfd9snngzL+KRtZtToVJxW/Fj1Ab9KHz+nukyGIWlICJ0XpgTBCFFFCAhDE0cki4/Nj09bdlUB5nqoU37WAmrGKJZUf23H6A8Pw+tlRVo/7UPEUBqvjJhenqa/BWT26abGPos9ZDZ7HRx3CEiLYAkkTdbBLlTCEPt9VSXHNzVoPm94XBYJB8j5bTbCVo46hA9MfQgk4lkqqVgb1vKOZnECbkooVBI4Rz5EkHOC0IjEolQZ2+1WLVqFSKRiNQkESHO7NwunTM8PEy9NhwOIxQKKdKM/KbRSWEca7Jo7ohEIrrXRJvnSx8AKCxMzCcJgqApolazRRMD0K5sebo6htSHh2wbLjBziFoM+X7/7QcAgNVrvgAACEII0eb5CBy7k5IPGTSSa8wwMT6mqHS1SG0Xb4JUVe/1Ae+P1I3GDkEQ8MqV7Qgcm0a0eR5+6HoPSxo/QbR5XjJNKcrikUSw95eUpnQI5AJruUNOumaJDAx7rxu5E/MwcYheU/V292Kge7G035JMK+9/OZFQWQEA2NDeARQlusMP7/qBu6PYvX4LgKe9NUEQ0jaLbsN2QfTcIX9ySeW1dB5B7e8nAAA/LdmPjqbDAJDSJPXvakDbZyeloD48PIwf978AILWjcPjQIR/5WbTRbi/wNFZUlQQd+zmD4w7Re2IFQUB1cRC1yYolYpTn51HP725twYb2DnS3JmaBa9+aK12nFfTV3VzyDwvU2Bm49bBVEKPuIFQXBwEAb574W0rTEoPGR1/fyzi4s6p4LZiPQ/Qoz89LW8H9sm5ueX6edE11cVCKJV75Lw6Aw4KQ5krPHQS5M4y4JJtubzp6rw/47O5dEVztEEKmlW3EWW7FVkHUb4dMJvv6p8NDvlAoJMUXPXfQ9mnQBKguDqKl84jxArsANyxQcWQ4JojWSJh0bQk0d6QN7Mk1FCP5ux3bBDHzn+G00BNFTwwvwjSoZ/L0aomiJYZXA7vjgpCBGE2MdE+6WSdUFa0Ue0euumoAqAUP6i7DUUH0pilyKQ5kgyOCsFib9iqOOYS7wxi2CcJdYQ5HHOK2KW43Y6sgxCVWDhJzHdsdQhOlqmiltM3jhxJHe1lay6V24UWxmU8ucpTYJggtkPPgnh5bHcIFyBzbJxf5gDAzPLGmLkc9pZ5ronpmtrf/9gPq+oYX1zz0YOoQI6t98gqXr2nIxzK5tGroWoeoHaFeYFLv54pTmAuirnha06S12peLojAXhKAVI9ItveqJ4kWBXCMIDaPr4DRRvCgGwECQo1vLxLXBJ2nP88pLCVbj+E0f3VqWMsF4aUD5XJgVY/PKBVLeweKXUo5/eH7Q9SK7YmC4NvgEAzf+AAB8e3XK9ZVmJ0xuvq+vTwSAy137pDSrBNFyiRfcATByiFwIwDoxaLzR+Gli43yF1VnbAhNBSCVd7toniWEXavHdjuOCHN1aJtIqya7Y4TWHONquqntYcndYJYheT8sLccSxAsorioYdgtj5PRwOh8PhcDgcDsc0/wG9E6WpZ+cfFQAAAABJRU5ErkJggg==" alt="Farmer" draggable="false"></span><span class="brand-row"><span class="brand-title">Auto Farmer</span><span class="brand-ver" id="brand-ver">v${typeof GM_info !== "undefined" && GM_info?.script?.version ? GM_info.script.version : "1.5.62"}</span></span></div><span id="run-state">Đang tắt</span>
        <div class="header-actions"><button id="mini-toggle-btn" type="button" title="Bật Auto Farmer" aria-label="Bật Auto Farmer">▶</button><button id="width-btn" type="button" title="Đổi cỡ bảng: Gọn (320px) ↔ Rộng (400px)" aria-label="Mở rộng chiều ngang bảng">↔</button><button id="minimize-btn" type="button" title="Thu nhỏ / Mở rộng" aria-label="Thu nhỏ bảng" aria-expanded="true">−</button></div>
      </div>
      <div id="panel-controls">
        <div class="actions"><button id="start">▶ Bật</button><button id="stop">■ Tắt</button></div>
        <nav class="panel-nav" aria-label="Nhóm cài đặt Auto Farmer"></nav>
      </div>
      <div id="panel-content">
        <details id="crop-settings" class="section-group panel-card" data-tab="farm"><summary>${panelIconHtml("crop", "🌱")} Hoa màu · Hạt giống & phân bón</summary>
          <small id="crop-season" class="info-banner">Đang đọc mùa trong game…</small>
          <label hidden>Chọn hạt giống Crop:
            <select id="crop-seed">
              <option value="Sunflower Seed">Sunflower Seed</option>
              <option value="Potato Seed">Potato Seed</option>
              <option value="Pumpkin Seed">Pumpkin Seed</option>
              <option value="Carrot Seed">Carrot Seed</option>
              <option value="Cabbage Seed">Cabbage Seed</option>
              <option value="Beetroot Seed">Beetroot Seed</option>
              <option value="Cauliflower Seed">Cauliflower Seed</option>
              <option value="Parsnip Seed">Parsnip Seed</option>
              <option value="Eggplant Seed">Eggplant Seed</option>
              <option value="Corn Seed">Corn Seed</option>
              <option value="Radish Seed">Radish Seed</option>
              <option value="Wheat Seed">Wheat Seed</option>
              <option value="Soybean Seed">Soybean Seed</option>
              <option value="Rice Seed">Rice Seed</option>
            </select>
          </label>
          <label>Hạt Crop dự phòng (khi hết hạt chính):
            <select id="crop-backup-seed"><option value="none">Không dùng</option></select>
          </label>
          <label>Phân bón Crop:
            <select id="crop-fertilizer">
              <option value="none">Không dùng</option>
              <option value="Sprout Mix">Sprout Mix</option>
              <option value="Rapid Root">Rapid Root</option>
              <option value="Sproutroot Surprise">Sproutroot Surprise</option>
            </select>
          </label>
          <small>Cấu hình riêng 4 ô hạt &amp; phân bón cho từng mùa. Khi chạy bot tự dùng bộ của mùa hiện tại.</small>
          <label><input id="buy-seed-crop" type="checkbox"> Mua tất cả hạt Crop đang bán</label>
        </details>
        <details id="fruit-settings" class="section-group panel-card" data-tab="farm"><summary>${panelIconHtml("fruit", "🍎")} Trái cây · Cây giống & phân bón</summary>
          <label>Chọn cây giống Fruit:
            <select id="fruit-seed">
              <option value="Apple Seed">Apple Seed</option>
              <option value="Orange Seed">Orange Seed</option>
              <option value="Blueberry Seed">Blueberry Seed</option>
              <option value="Banana Plant">Banana Plant</option>
              <option value="Lemon Seed">Lemon Seed</option>
              <option value="Tomato Seed">Tomato Seed</option>
              <option value="Celestine Seed">Celestine Seed · Full Moon</option>
              <option value="Lunara Seed">Lunara Seed · Full Moon</option>
              <option value="Duskberry Seed">Duskberry Seed · Full Moon</option>
            </select>
          </label>
          <label>Hạt Fruit dự phòng (khi hết hạt chính):
            <select id="fruit-backup-seed"><option value="none">Không dùng</option></select>
          </label>
          <label>Phân bón Fruit:
            <select id="fruit-fertilizer">
              <option value="none">Không dùng</option>
              <option value="Fruitful Blend">Fruitful Blend</option>
              <option value="Turbofruit Mix">Turbofruit Mix</option>
            </select>
          </label>
          <small>Thu → chặt gốc → trồng lại. Chọn hạt &amp; phân bón riêng từng ô cho cả 4 mùa.</small>
          <label><input id="buy-seed-fruit" type="checkbox"> Mua tất cả hạt Fruit đang bán</label>
        </details>
        <details id="seed-buy-settings" class="panel-card" data-tab="farm"><summary>${panelIconHtml("flower", "🌸")} Hoa · Thu hoạch, trồng & hạt giống</summary>
          <label><input id="auto-harvest-flower" type="checkbox"> Tự thu hoạch hoa sẵn sàng</label>
          <label><input id="auto-plant-flower" type="checkbox"> Tự trồng hoa trên luống trống</label>
          <small id="flower-season">Đang đọc mùa trong game…</small>
          <label class="field-card">Cách trồng:<select id="flower-mode"><option value="best">Best recipe · SFL World</option><option value="manual">Thông thường · Chọn hạt và nguyên liệu</option></select></label>
          <div id="flower-plan" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0">
            ${[1,2,3,4].map(rank => `<select id="flower-target-${rank}" aria-label="Hoa mục tiêu ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Hoa ${rank}</option>${Object.keys(FLOWER_RECIPES).map(name => `<option value="${name}">${name}</option>`).join("")}</select>`).join("")}
            ${[1,2,3,4].map(rank => `<input id="flower-quantity-${rank}" aria-label="Số lượng hoa ${rank}" type="number" min="0" max="9999" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
          </div>
          <small>Trồng theo thứ tự 1 → 4. Để trống hoặc 0: bỏ qua. Số lượng giảm sau mỗi lần trồng bước cuối được xác nhận; không tính hoa trung gian.</small>
          <small id="flower-recipe-status">Chọn hoa mục tiêu để tự đi theo công thức. Công thức không bảo đảm kết quả lai.</small>
          <label class="field-card">Hạt hoa:<select id="flower-seed" disabled><option value="">Đang đọc mùa…</option></select></label>
          <label class="field-card">Nguyên liệu lai:<select id="flower-crossbreed"><option value="none">Chọn nguyên liệu</option>${Object.entries({ ...FLOWER_BREEDS[0], ...FLOWER_BREEDS[1] }).map(([name, amount]) => `<option value="${name}">${name} · ${amount}/luống</option>`).join("")}</select></label>
          <small id="flower-plant-status" role="status">Mỗi luống dùng 1 hạt và nguyên liệu lai đã chọn.</small>
          <label><input id="buy-seed-flower" type="checkbox"> Mua tất cả hạt Flower đang bán</label>
          <small>Thu hoa sẵn sàng trước, sau đó trồng lại nếu đã bật. Trồng đúng mùa, chờ khi thiếu nguyên liệu. Bật/tắt cả nhóm Hoa và đổi vị trí trong Thứ tự ưu tiên.</small>
        </details>
        <details id="speed-settings" class="section-group panel-card" data-tab="farm" open><summary>${panelIconHtml("speed", "⏱")} Tốc độ trồng, bón & thu hoạch</summary>
          <div class="fields">
          <label>Bón phân (ms)
            <input id="fertilizer-interval" type="number" min="100" max="60000" step="50" value="300">
          </label>
          <label>Thu Crop / Fruit (ms)
            <input id="harvest-interval" type="number" min="100" max="60000" step="50" value="1500">
          </label>
          <label>Trồng Crop/Fruit (ms)
            <input id="grow-interval" type="number" min="100" max="60000" step="50" value="1500">
          </label>
          </div>
          <small>Số nhỏ hơn = nhanh hơn. Áp dụng ngay khi đang chạy; vẫn chờ game xác nhận thao tác.</small>
          <label><input id="auto-next-seed" type="checkbox" checked> Dùng hạt theo thứ tự 1 → 2 → 3 → 4 (tắt: chỉ dùng ô 1)</label>
        </details>
        <details id="wood-settings" class="section-group panel-card" data-tab="mining"><summary>${panelIconHtml("wood", "🌳")} Chặt cây & mua rìu</summary>
          <div class="fields">
          <label>Click mỗi lượt:
            <input id="mining-clicks" type="number" min="1" max="30" step="1" value="3">
          </label>
          <label>Khoảng nghỉ (ms):
            <input id="mining-interval" type="text" inputmode="numeric" autocomplete="off" value="300">
          </label>
          </div>
          <small id="mining-rate" class="info-banner"></small>
          <label><input id="auto-daily-shipment" type="checkbox" checked> Daily Shipment · Restock Free mỗi ngày</label>
          <label><input id="auto-axe-restock" type="checkbox"> Restock Workbench · 10 gem khi hết rìu</label>
          <label><input id="auto-buy-axe" type="checkbox"> Tự mua rìu khi hết</label>
          <label class="field-card">Số rìu mua mỗi lần hết (hoặc max):<input id="axe-buy-amount" type="text" min="1" max="1000" value="10" placeholder="10, 350 hoặc max"></label>
          <small>350 hoặc max: dùng nút Craft lớn bên dưới Craft 10. Số khác: dùng Craft 1/Craft 10.</small>
          <small>Mua rìu theo số lượng đã nhập. Dừng sớm nếu hết hàng hoặc thiếu xu. Restock bằng gem là tùy chọn riêng.</small>
        </details>
        <details id="stone-settings" class="section-group panel-card" data-tab="mining"><summary>${panelIconHtml("stone", "◆")} Đào đá & mua cuốc</summary>
          <div class="fields">
            <label>Click mỗi lượt:<input id="stone-clicks" type="number" min="1" max="30" step="1" value="3"></label>
            <label>Nghỉ mỗi lượt (ms):<input id="stone-interval" type="number" min="10" max="60000" step="10" value="300"></label>
          </div>
          <small id="stone-rate" class="info-banner"></small>
          <label><input id="auto-buy-pickaxe" type="checkbox"> Tự mua cuốc đào đá khi hết</label>
          <label class="field-card">Số cuốc mua mỗi lần hết (hoặc max):<input id="pickaxe-buy-amount" type="text" min="1" max="1000" value="10" placeholder="10, 350 hoặc max"></label>
          <small>350 hoặc max: dùng nút Craft lớn bên dưới Craft 10. Số khác: dùng Craft 1/Craft 10.</small>
          <small>Mua Pickaxe theo số lượng đã nhập bằng xu và gỗ. Dừng sớm nếu hết hàng hoặc thiếu nguyên liệu.</small>
        </details>
        <details id="salt-node-settings" class="section-group panel-card" data-tab="mining"><summary>${panelIconHtml("saltNode", "🧂")} Cào muối · Salt Nodes</summary>
          <label class="feature-switch"><span>Tự cào muối ở Salt Nodes</span><input id="auto-salt-node" type="checkbox"></label>
          <label><input id="auto-buy-salt-rake" type="checkbox"> Tự mua Salt Rake khi hết</label>
          <label class="field-card">Số Salt Rake mua mỗi lần hết (hoặc max):<input id="salt-rake-buy-amount" type="text" min="1" max="1000" value="10" placeholder="10, 350 hoặc max"></label>
          <small>Cào Salt Nodes ven biển khi có lượt sẵn sàng; tự mua Salt Rake tại Workbench khi hết.</small>
          <p id="salt-node-status" class="info-banner" role="status">Salt Nodes: đang đọc dữ liệu…</p>
        </details>
        <details id="hen-settings" class="panel-card" data-tab="care"><summary>${panelIconHtml("hen", "🐔")} Hen House · Chăm sóc gà</summary>
          <label><input id="auto-hen" type="checkbox"> Tự vào Hen House</label>
          <div class="hen-schedule"><span class="hen-eyebrow">◷ LỊCH CHĂM GÀ</span><small id="hen-timing-status">Đang chờ đọc lịch chăm gà.</small></div>
          <div class="hen-block">
            <label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-care", "♡")}</span><span class="hen-option-copy"><b>Animal Tools</b><small>Chăm đúng lúc gà yêu cầu</small></span><input id="hen-care" type="checkbox" checked></label>
            <p class="hen-note">Tối đa 2 lần mỗi giấc ngủ · Khoảng nghỉ ở cuối mục này.</p>
          </div>
          <div class="hen-block">
            <label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-feed", "♧")}</span><span class="hen-option-copy"><b>Cho gà ăn</b><small>Theo loại thức ăn gà yêu cầu</small></span><input id="hen-feed" type="checkbox" checked></label>
            <div class="hen-food-grid" role="group" aria-label="Thức ăn cho phép sử dụng">
              <label class="hen-food"><input id="hen-food-kernel" type="checkbox" checked><span class="hen-food-icon" aria-hidden="true">${panelIconHtml("hen-food-kernel", "🌽")}</span><span><b>Kernel Blend</b><small>Ngô</small></span></label>
              <label class="hen-food"><input id="hen-food-hay" type="checkbox" checked><span class="hen-food-icon" aria-hidden="true">${panelIconHtml("hen-food-hay", "🌾")}</span><span><b>Hay</b><small>Lúa mì</small></span></label>
              <label class="hen-food"><input id="hen-food-barley" type="checkbox" checked><span class="hen-food-icon" aria-hidden="true">${panelIconHtml("hen-food-barley", "🌱")}</span><span><b>NutriBarley</b><small>Lúa mạch</small></span></label>
              <label class="hen-food"><input id="hen-food-mixed" type="checkbox" checked><span class="hen-food-icon" aria-hidden="true">${panelIconHtml("hen-food-mixed", "🥣")}</span><span><b>Mixed Grain</b><small>Hỗn hợp</small></span></label>
            </div>
            <p class="hen-note">Chỉ dùng loại đã tích. Nếu thiếu, tự làm vừa đủ phần ăn từ crop trong kho rồi cho gà ăn.</p>
          </div>
          <div class="hen-block"><label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-collect", "🥚")}</span><span class="hen-option-copy"><b>Thu sản phẩm</b><small>Tự thu khi gà sẵn sàng</small></span><input id="hen-collect" type="checkbox" checked></label></div>
          <div class="hen-block"><label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-cure", "💊")}</span><span class="hen-option-copy"><b>Chữa gà ốm</b><small>Dùng Barn Delight khi có trong kho</small></span><input id="hen-cure" type="checkbox"></label></div>
          <details class="delivery-npc-details" style="margin-top:6px"><summary><span style="display:inline-flex;align-items:center;gap:5px">${panelIconHtml("hen-bounty-ticket", "🎫")} Bounties gà ốm &amp; Tự mua gà</span><span style="font-size:10px;color:var(--muted)">Mở / Thu gọn</span></summary>
            <div style="padding:4px 0 8px">
              <label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-bounty-ticket", "🎫")}</span><span class="hen-option-copy"><b>Đổi gà ốm lấy Vé sự kiện</b><small>Duende Cap / Chapter Bounties (ưu tiên trước)</small></span><input id="hen-bounty-ticket" type="checkbox"></label>
              <label class="hen-option" style="margin-top:6px"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-bounty-coins", "C")}</span><span class="hen-option-copy"><b>Đổi gà ốm lấy Coins</b><small>Coins Bounties</small></span><input id="hen-bounty-coins" type="checkbox"></label>
              <label class="hen-option" style="margin-top:6px"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-auto-buy", "🐣")}</span><span class="hen-option-copy"><b>Tự mua gà mới khi trống chuồng</b><small>Mua gà mới (50 Coins) sau khi bán / còn slot</small></span><input id="hen-auto-buy" type="checkbox"></label>
              <div class="fields" style="margin-top:6px">
                <label style="grid-column:1/-1">Độ chênh cấp tối đa khi bán gà ốm (0 = khớp đúng cấp)<input id="hen-bounty-max-diff" type="number" min="0" max="15" step="1" value="2"></label>
              </div>
              <p id="hen-bounty-status" class="hen-note">Bounty gà: chưa đọc được danh sách.</p>
            </div>
          </details>
          <div class="fields">
            <label style="grid-column:1/-1">Chăm sóc gà (ms)<input id="hen-interval" type="number" min="100" max="60000" step="50" value="100"><small>Animal Tools · Cho ăn · Thu trứng</small></label>
          </div>
        </details>
        <details id="pet-settings" class="panel-card" data-tab="care"><summary>${panelIconHtml("pet", "🐾")} Pet House · Thú cưng</summary>
          <label><input id="auto-pet" type="checkbox"> Tự chăm sóc Pet House</label>
          <label><input id="pet-wake" type="checkbox" checked> Đánh thức / vuốt pet</label>
          <label><input id="pet-feed" type="checkbox" checked> Cho pet ăn food</label>
          <label><input id="pet-auto-cook" type="checkbox"> Tự nấu món thiếu</label>
          <label class="field-card"><span>Thứ tự ưu tiên món</span><select id="pet-feed-order"><option value="default">Mặc định (theo game)</option><option value="easy">Easy trước (tiết kiệm)</option><option value="hard">Hard trước (nhiều XP/Energy)</option></select></label>
          <label class="field-card"><span>Giữ tồn kho tối thiểu (món đã tích)</span><input id="pet-keep-stock" type="number" min="0" max="99" step="1" value="1"></label>
          <details id="pet-food-picker" class="field-card">
            <summary id="pet-food-summary" style="cursor:pointer;font-weight:600;color:#d9e7cc">Món được phép cho ăn (0/${PET_ALL_FOODS.length})</summary>
            <input id="pet-food-search" type="text" data-ui-only="true" placeholder="Tìm món, bếp hoặc độ khó (easy, medium, hard)...">
            <div class="pet-food-tools"><button id="pet-food-all" type="button">Chọn hết</button><button id="pet-food-none" type="button">Bỏ hết</button><button type="button" data-pet-diff="easy">+Easy</button><button type="button" data-pet-diff="medium">+Med</button><button type="button" data-pet-diff="hard">+Hard</button></div>
            <div class="pet-food-list">${PET_ALL_FOODS.map(food => { const [tag, bName] = petFoodTag(food); const diff = PET_REQUESTS.easy.includes(food) ? "easy" : PET_REQUESTS.medium.includes(food) ? "medium" : "hard"; const icon = cookingIcon(food); return `<label title="${food} (${bName} · ${diff})" data-diff="${diff}" data-search="${(food + " " + bName + " " + tag + " " + diff).toLowerCase()}"><input id="${PET_FOOD_ID(food)}" type="checkbox" data-pet-food="${food}">${icon ? `<img class="pet-food-icon" src="${icon}" alt="" loading="lazy">` : ""}<span class="pet-food-name">${food}</span><span class="seed-count" data-seed-count="${food}">…</span><span class="pet-food-tag">${tag}</span></label>`; }).join("")}</div>
          </details>
          <small>Chỉ cho ăn &amp; tự nấu các món đã tích. Nếu bật Tự nấu món thiếu, tự mở Fire Pit / Kitchen / Deli / Smoothie Shack khi đủ nguyên liệu.</small>
          <p id="pet-status" class="info-banner" role="status">Pet House: chưa chạy.</p>
          <div id="pet-list" class="pet-list" hidden></div>
        </details>
        <details id="honey-settings" class="panel-card" data-tab="care"><summary>${panelIconHtml("honey", "🍯")} Thu mật ong</summary>
          <label><input id="auto-honey" type="checkbox" checked> Tự thu mật ong khi tổ đầy</label>
        </details>
        <details id="composter-settings" class="panel-card" data-tab="care"><summary>${panelIconHtml("compost", "♻")} Ủ phân · Composter</summary>
          <label><input id="compost-bin" type="checkbox" checked> Compost Bin</label>
          <label><input id="compost-turbo" type="checkbox" checked> Turbo Composter</label>
          <label><input id="compost-premium" type="checkbox" checked> Premium Composter</label>
          <small>Collect → Compost. Không dùng Add Eggs. Nút chưa sẵn sàng sẽ thử lại sau.</small>
        </details>
        ${Object.entries(COOKING_BUILDINGS).map(([kind, name]) => `<details id="${kind}-settings" class="panel-card" data-tab="cooking"><summary>${panelIconHtml(kind, { firepit: "🔥", kitchen: "🍳", bakery: "🧁", deli: "🥪", smoothie: "🥤", fishmarket: "🐟" }[kind] || "🍲")} ${name} · Nấu ăn</summary>
          <label><input id="auto-${kind}" type="checkbox"> Tự nấu & thu món tại ${name}</label>
          <div class="field-card">
            <span class="block-caption">CHỌN MÓN & SỐ LƯỢT · Ô 1 → 4</span>
            <div id="${kind}-plan-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0">
              ${[1,2,3,4].map(rank => `<select id="${kind}-food-${rank}" data-food="true" data-kind="${kind}" aria-label="${name} món ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Món ${rank}</option>${COOKING_FOODS[kind].map(food => `<option value="${food}">${food}</option>`).join("")}</select>`).join("")}
              ${[1,2,3,4].map(rank => `<input id="${kind}-amount-${rank}" aria-label="Số lượng ${name} ${rank}" type="number" min="0" max="1000" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
            </div>
          </div>
          <small>Chạy ô 1 → 4. Để trống hoặc 0: bỏ qua. Xong 1 lượt tự trừ 1; thiếu nguyên liệu sẽ không bấm mở bếp.</small>
          <small id="${kind}-status" role="status">Chưa có đợt nấu. Tiến độ được lưu khi tải lại trang.</small>
        </details>`).join("")}
        <details id="salt-settings" class="panel-card" data-tab="cooking"><summary>${panelIconHtml("salt", "🧂")} Aging Shed · Muối, Cá & Lên men</summary>
          <label class="feature-switch"><span>Bật Aging Shed (Muối cá, Refined Salt & Lên men)</span><input id="auto-salt" type="checkbox"></label>
          <div class="salt-mode-row">
            <label class="salt-toggle"><input id="auto-salt-fish" type="checkbox" checked><span><b>Muối cá</b><small>Tự chọn và nhận mẻ xong</small></span></label>
            <label class="salt-toggle"><input id="auto-refined-salt" type="checkbox" checked><span><b>Refined Salt</b><small>Làm khi không có cá</small></span></label>
          </div>
          <label class="field-card" style="margin-top:6px"><span>Số lượt Refined Salt (trống = vô hạn, 0 = dừng)</span><input id="refined-salt-amount" type="number" min="0" max="9999" step="1" placeholder="Trống = vô hạn"></label>
          <label class="feature-switch" style="margin-top:6px"><span>Bật Fermentation Rack (Lên men tự động)</span><input id="auto-fermentation" type="checkbox"></label>
          <div class="salt-plan-heading"><b>Lên men (Fermentation)</b><span>Ô 1 → 4</span></div>
          <div id="ferm-plan" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:6px 0">
            ${[1,2,3,4].map(rank => `<select id="ferm-recipe-${rank}" aria-label="Lên men ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Món ${rank}</option><optgroup label="Pickled / Phân bón / Salt">${Object.keys(FERMENTATION_STATIC_RECIPES).map(n => `<option value="${n}">${n}</option>`).join("")}</optgroup><optgroup label="Bait (Cá Aged / Prime)">${FERMENTATION_BAIT_NAMES.map(n => `<option value="${n}">${n}</option>`).join("")}</optgroup></select>`).join("")}
            ${[1,2,3,4].map(rank => `<input id="ferm-amount-${rank}" aria-label="Số lượt lên men ${rank}" type="number" min="0" max="9999" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
          </div>
          <small id="ferm-status" role="status">Fermentation: chưa chạy.</small>
          <div class="salt-plan-heading"><b>Cá ưu tiên</b><span>Ô 1 → 4</span></div>
          <div id="fish-salt-plan" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0">
            ${[1,2,3,4].map(rank => `<select id="salt-fish-${rank}" aria-label="Cá muối ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Cá ${rank}</option>${SALT_FISH_NAMES.map(name => `<option value="${name}">${name}</option>`).join("")}</select>`).join("")}
            ${[1,2,3,4].map(rank => `<input id="salt-fish-amount-${rank}" aria-label="Số lượng cá ${rank}" type="number" min="0" max="9999" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
          </div>
          <small>Thu mẻ đã xong, ưu tiên lên men & muối cá theo ô 1 → 4; khi không có cá được chọn thì làm Refined Salt. Không thao tác khi mẻ đang chờ.</small>
        </details>
        <details id="crafting-settings" class="section-group panel-card" data-tab="craft" open><summary>${panelIconHtml("crafting", "🧰")} Crafting Box · Chế tạo</summary>
          <label class="feature-switch"><span>Bật Crafting Box (Tự thu & chế tạo)</span><input id="auto-crafting" type="checkbox"></label>
          <div class="salt-mode-row">
            <label class="salt-toggle"><input id="auto-crafting-collect" type="checkbox" checked><span><b>Tự thu đồ xong</b><small>Nhận ngay khi hoàn tất</small></span></label>
            <label class="salt-toggle"><input id="auto-crafting-queue" type="checkbox" checked><span><b>Tự xếp hàng chờ</b><small>1 slot thường · 4 slot VIP</small></span></label>
          </div>
          <div class="salt-plan-heading"><b>Công thức ưu tiên</b><span>Ô 1 → 4</span></div>
          <div id="crafting-plan-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0">
            ${[1,2,3,4].map(rank => `<select id="crafting-recipe-${rank}" data-food="true" aria-label="Công thức Crafting Box ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Món ${rank}</option></select>`).join("")}
            ${[1,2,3,4].map(rank => `<input id="crafting-amount-${rank}" aria-label="Số lượng chế tạo ${rank}" type="number" min="0" max="9999" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
          </div>
          <small>Tự nạp mọi công thức đã mở khóa trong Crafting Box. Món Instant (0s) làm ngay không tốn slot; món có giờ tự nhồi đủ slot. Không dùng nhầm đồ đang đặt hoặc đang mặc.</small>
          <small id="crafting-status" role="status">Crafting Box: chưa chạy.</small>
        </details>
        <details id="delivery-settings" class="section-group panel-card" data-tab="delivery" open><summary>${panelIconHtml("delivery", "📦")} Delivery · Giao đơn</summary>
          <label class="feature-switch"><span>Bật tự động giao đơn Delivery</span><input id="auto-delivery" type="checkbox"></label>
          <div class="delivery-reward-row">
            <label class="salt-toggle"><input id="delivery-tickets" type="checkbox" checked><span><b>Vé sự kiện</b><small>Tickets</small></span></label>
            <label class="salt-toggle"><input id="delivery-coins" type="checkbox" checked><span><b>Coins</b><small>Tiền vàng</small></span></label>
            <label class="salt-toggle"><input id="delivery-sfl" type="checkbox"><span><b>FLOWER</b><small>Đơn SFL</small></span></label>
          </div>
          <div class="delivery-price-bar">
            <span id="delivery-price-meta">Giá P2P: đang chờ tải...</span>
            <button id="delivery-price-refresh" type="button">↻ Cập nhật giá</button>
          </div>
          <details class="delivery-npc-details"><summary><span style="display:inline-flex;align-items:center;gap:5px">${panelIconHtml("general", "⚙")} Cài đặt Delivery</span><span style="font-size:10px;color:var(--muted)">Mở / Thu gọn</span></summary>
            <div style="padding:4px 0 8px">
              <label class="feature-switch"><span>Chỉ giao khi Cost &lt; Reward (P2P -10%)</span><input id="delivery-profit-only" type="checkbox" checked></label>
              <label class="feature-switch"><span>Tự nấu ăn / ướp cá cho đơn lãi thiếu món</span><input id="delivery-auto-cook" type="checkbox"></label>
              <label class="feature-switch"><span>Tự bỏ qua đơn lỗ / bị chặn (đủ 24h)</span><input id="delivery-auto-skip" type="checkbox"></label>
              <div class="fields">
                <label>1 FLOWER = Coins<input id="delivery-coins-per-flower" type="number" min="1" max="1000000" step="1" value="320"></label>
                <label>Tối đa 🌸/Vé (0=thả)<input id="delivery-max-ticket-cost" type="number" min="0" max="100" step="0.05" value="0.5"></label>
              </div>
              <label><input id="delivery-allow-sfl-cost" type="checkbox"> Cho phép giao đơn yêu cầu trả FLOWER (mặc định chặn)</label>
              <label>Giới hạn Coins tối đa mỗi đơn (0 = chặn đơn đòi Coins)<input id="delivery-max-coins" type="number" min="0" max="10000000" step="1" value="0"></label>
              <label>Vật phẩm cần giữ / không giao (cách nhau bằng dấu phẩy)<textarea id="delivery-blacklist" placeholder="Ví dụ: Egg, Honey, Apple Cake"></textarea></label>
              <details class="delivery-npc-details" style="margin-bottom:0"><summary><span>Chọn NPC được phép giao</span><span id="delivery-npc-count">24/24</span></summary>
                <div id="delivery-npc-groups"></div>
              </details>
            </div>
          </details>
          <small id="delivery-status" role="status">Delivery: đang tắt.</small>
          <div id="delivery-filter-bar" class="delivery-filter-bar">
            <button type="button" data-filter="all" class="active">Tất cả</button>
            <button type="button" data-filter="ready">Sẵn sàng</button>
            <button type="button" data-filter="done">Đã giao</button>
            <button type="button" data-filter="skip">Bị chặn</button>
          </div>
          <div id="delivery-detail-panel" class="delivery-detail-panel" hidden></div>
          <div id="delivery-orders-list" class="delivery-orders-list"></div>
        </details>
        <details id="social-settings" class="section-group panel-card" data-tab="social" open><summary>${panelIconHtml("social", "🤝")} Help farm</summary>
          <div class="social-mode-row">
            <label class="social-toggle"><input id="social-help" type="checkbox"><span><b>🤝 Giúp farm</b><small>Rác, dự án & thăm pet</small></span></label>
            <label class="social-toggle"><input id="social-cheer" type="checkbox"><span><b>📣 Gửi Cheers</b><small>Tặng Cheer bạn bè</small></span></label>
          </div>
          <label class="field-card social-limit-card"><span>Số farm tối đa mỗi đợt</span><input id="social-limit" type="number" min="1" max="100" value="5"></label>
          <div class="field-card">
            <div class="social-list-head">
              <div class="social-list-title"><span>Danh sách Farm ID</span><small id="social-list-meta">0 farm</small></div>
              <button id="social-add-farm" type="button">＋ Thêm farm</button>
            </div>
            <div class="social-col-head">
              <span class="social-col-id">Thứ tự · Farm ID</span>
              <button type="button" class="social-col-btn" data-role="help" title="Bật/tắt nhanh Giúp farm (dọn rác, dự án, pet) cho tất cả dòng">🤝</button>
              <button type="button" class="social-col-btn" data-role="cheer" title="Bật/tắt nhanh Cheers cho tất cả dòng">📣</button>
              <span class="social-col-pad"></span>
            </div>
            <textarea id="social-farms" hidden></textarea>
            <div id="social-farm-rows"></div>
          </div>
          <small>Tự chạy 1 đợt/ngày theo thứ tự #1 → giới hạn đợt; dòng tắt hết (—) tự bỏ qua. Xong tự về farm nhà.</small>
          <button id="social-again" type="button">↻ Chạy lại danh sách</button>
          <p id="social-status" class="info-banner" role="status">Bạn bè: chưa chạy.</p>
        </details>
        <details id="gift-settings" class="section-group panel-card" data-tab="social" open><summary>${panelIconHtml("gift", "🎁")} Quà tặng · Player Gifts</summary>
          <label><input id="auto-gift-claim" type="checkbox" checked> Tự nhận quà chờ từ bạn bè</label>
          <label><input id="auto-gift-send" type="checkbox"> Tự gửi quà mỗi ngày (VIP · 1 quà/ngày UTC)</label>
          <label class="field-card"><span>Farm ID nhận quà (cố định)</span><input id="gift-target-farm" type="text" inputmode="numeric" autocomplete="off" placeholder="Nhập 1 Farm ID mutual (VD: 12345)"></label>
          <small>Chỉ gửi đúng Farm ID đã nhập nếu hai bên theo dõi nhau (mutual) và tài khoản có VIP. Không tự chọn người khác.</small>
          <p id="gift-status" class="info-banner" role="status">Quà tặng: sẵn sàng.</p>
        </details>
        <details id="priority-section" class="section-group panel-card" data-tab="settings"><summary>${panelIconHtml("priority", "📋")} Thứ tự ưu tiên</summary>
          <small>Kéo và thả các ô lắp ghép để đổi thứ tự chạy (#1 → cuối). Hỗ trợ phím ↑/↓ khi chọn ô.</small>
          <input id="priority-search" type="text" data-ui-only="true" placeholder="Lọc nhanh nhóm...">
          <div class="priority-tools"><span id="priority-count"></span><button id="priority-filter" type="button" aria-pressed="false">Chỉ hiện đang bật</button></div>
          <div class="toggles" id="group-priorities">
            <label><input type="checkbox" data-kind="wood" checked> Gỗ</label>
            <label><input type="checkbox" data-kind="stone"> Đá</label>
            <label><input type="checkbox" data-kind="crop"> Crop · Hoa màu</label>
            <label><input type="checkbox" data-kind="fruit" checked> Fruit · Trái cây</label>
          </div>
        </details>
        <details id="power-settings" class="section-group panel-card" data-tab="settings"><summary>${panelIconHtml("power", "⚡")} Kỹ năng · Power Skills</summary>
          <label><input id="power" type="checkbox"> Tự dùng Power Skills khi sẵn sàng</label>
          <small>8 Power Skills hồi chiêu · đã mở khóa xếp trên, tích chọn skill muốn tự dùng:</small>
          <div id="power-skills-list" role="group" aria-label="Power Skills"></div>
          <p id="power-status" class="info-banner" role="status">Power Skills: đang tắt.</p>
        </details>
        <details id="map-view-settings" class="panel-card" data-tab="settings"><summary>${panelIconHtml("map", "🗺")} Bản đồ · Zoom & căn giữa</summary>
          <label class="field-card">Zoom bản đồ (%)<input id="map-zoom" type="number" min="50" max="100" step="5" value="75"></label>
          <label><input id="auto-map-view" type="checkbox" checked> Tự áp dụng khi vào đảo</label>
          <button id="apply-map-view" type="button">Áp dụng & căn giữa</button>
          <small>50% thu nhỏ nhất · 100% bình thường. Tự lưu mức đã chọn.</small>
        </details>
        <details id="backup-settings" class="section-group panel-card" data-tab="settings"><summary>${panelIconHtml("backup", "💾")} Sao lưu &amp; Khôi phục cấu hình</summary>
          <div class="cfg-btn-grid">
            <button id="cfg-copy" type="button">📋 Copy JSON</button>
            <button id="cfg-paste-toggle" type="button">📥 Dán JSON</button>
            <button id="cfg-download" type="button">💾 Tải file .json</button>
            <button id="cfg-upload-btn" type="button">📂 Chọn file .json</button>
          </div>
          <input id="cfg-import-file" type="file" accept=".json,application/json" data-ui-only="true" hidden>
          <div id="cfg-paste-wrap" hidden>
            <textarea id="cfg-json-box" data-ui-only="true" placeholder="Dán chuỗi JSON cấu hình vào đây rồi bấm Áp dụng..."></textarea>
            <div class="cfg-btn-grid">
              <button id="cfg-paste-apply" type="button">✓ Áp dụng JSON</button>
              <button id="cfg-paste-cancel" type="button">Hủy</button>
            </div>
          </div>
          <button id="cfg-reset" type="button">↺ Reset cấu hình mặc định</button>
          <small id="cfg-backup-status">Xuất JSON để sao lưu hoặc đồng bộ sang trình duyệt/máy khác. Sau khi nhập hoặc reset, trang sẽ tự tải lại.</small>
        </details>
        <details id="general-settings" class="section-group panel-card" data-tab="settings"><summary>${panelIconHtml("general", "⚙")} Tự động hóa & hướng dẫn</summary>
          <label><input id="auto-recover" type="checkbox" checked> 🛡️ Tự phục hồi &amp; chống treo 24/7 (cooldown 60s + tự reload an toàn)</label>
          <label><input id="auto-continue-disaster" type="checkbox" checked> Tiếp tục sự kiện / chuyển mùa</label>
          <label><input id="auto-close-dialog" type="checkbox" checked> Tự đóng hộp thoại (bấm ngoài / X)</label>
          <label><input id="auto-daily-reward" type="checkbox" checked> Tự nhận Daily Reward mỗi ngày (qua 00:00 UTC)</label>
          <label><input id="auto-reward-box" type="checkbox" checked> Tự nhận hộp quà / Airdrop (trên đảo &amp; popup)</label>
          <label><input id="auto-love-island" type="checkbox"> Tự động Love Island (Boulder/Kraken + Push/Buttons &amp; mở box)</label>
          <label><input id="auto-solve-captcha" type="checkbox"> Tự động giải CAPTCHA (Rotate, Drag Crop &amp; Jigsaw)</label>
          <label class="field-card">Dừng sau N lỗi CAPTCHA liên tiếp<input id="captcha-max-fails" type="number" min="1" max="10" step="1" value="3"></label>
          <label><input id="anti-ban-jitter" type="checkbox" checked> Dao động nhịp thao tác ±20% (Humanize Jitter)</label>
          <label><input id="anti-ban-break" type="checkbox"> Nghỉ giải lao theo chu kỳ (Session Guard)</label>
          <div class="fields">
            <label>Chạy (phút)<input id="anti-ban-run-mins" type="number" min="5" max="240" step="1" value="45"></label>
            <label>Nghỉ (phút)<input id="anti-ban-break-mins" type="number" min="1" max="60" step="1" value="4"></label>
          </div>
          <label><input id="auto-reload" type="checkbox" checked> Làm mới lúc 07:00 mỗi ngày (UTC+7)</label>
          <label><input id="auto-giant-fruit" type="checkbox" checked> Tự nhận & làm mới Big Orange / Apple / Banana bằng Coin</label>
          <small>Kéo tiêu đề để di chuyển. Nhấn − để thu gọn, Esc để dừng. Tool tự chọn phân/hạt giống đã thiết lập và chờ game xác nhận trước khi thao tác.</small>
          <small>Ctrl+Alt+F để khôi phục UI nếu bị ẩn hoặc lệch màn hình.</small>
        </details>
      </div>
      <div id="status-wrap">
        <div id="status-head" role="button" tabindex="0" aria-expanded="false" title="Bấm để mở/thu gọn lịch sử 15 dòng gần nhất">
          <span class="status-label">HOẠT ĐỘNG</span>
          <span id="status-log-meta">Lịch sử ▾</span>
        </div>
        <p id="status" role="status">Đang tắt.</p>
        <div id="status-log-panel" hidden>
          <div class="status-log-tools">
            <span id="status-log-count">0 dòng</span>
            <button id="status-log-copy" type="button">📋 Copy</button>
            <button id="status-log-clear" type="button">Xóa</button>
          </div>
          <div id="status-log-list"></div>
        </div>
      </div>
    </section>`;
  document.body.append(host);
  function mountPanel() {
    const parent = document.fullscreenElement || document.body || document.documentElement;
    if (!parent) return;
    if (host.parentElement !== parent) parent.append(host);
  }
  mountPanel();
  // Keep panel interactions from bubbling into the game's map controls.
  for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "wheel", "touchstart", "touchmove", "dragstart", "dragover", "drop"])
    host.addEventListener(type, event => event.stopPropagation(), { passive: true });
