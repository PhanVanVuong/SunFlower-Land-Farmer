// ==UserScript==
// @name         Sunflower Land Auto Farmer
// @namespace    local.sunflower.auto-farmer
// @version      1.5.43
// @description  Tự động chăm cây, trồng lại và dùng Power Skill khi có thông báo sẵn sàng.
// @match        https://sunflower-land.com/*
// @updateURL    https://raw.githubusercontent.com/PhanVanVuong/SunFlower-Land-Farmer/main/sunflower_land_auto_farmer.js
// @downloadURL  https://raw.githubusercontent.com/PhanVanVuong/SunFlower-Land-Farmer/main/sunflower_land_auto_farmer.js
// @run-at       document-end
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      sfl.world
// @noframes
// ==/UserScript==

(() => {
  "use strict";

  if (document.getElementById("sfl-auto-farmer")) return;
