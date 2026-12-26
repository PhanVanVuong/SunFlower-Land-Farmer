# Quickstart Validation: Đồng Bộ Tính Toán Thời Gian Hồi Tài Nguyên, Thú & Power Skills

**Feature**: `006-sync-boost-timers` | **Date**: 2026-12-26

## Prerequisites

- Node.js installed in workspace `e:\sunflower-land-famer`.
- Edits applied only under `src/` (`src/core/game-bridge.js`, `src/modules/hen-house.js`, `src/modules/flowers.js`, `src/modules/power-skills.js`) and `tests/`.

## Validation Commands

1. Build bundle, syntax-check `sunflower_land_auto_farmer.js`, and run the entire automated unit test suite:
   ```powershell
   node scripts/build.js --verify
   ```
   **Expected**: Exit code `0`, `node --check PASS`, 100% tests in `tests/*.test.cjs` PASS (0 failures).

2. Run targeted timer/boost test suites directly during iteration:
   ```powershell
   node --test tests/boost-windows.test.cjs tests/wait-timers.test.cjs tests/hen-feed-mix.test.cjs tests/power-skills.test.cjs tests/flower-plant.test.cjs
   ```
   **Expected**: All test cases for `BOOST_EXPIRY_MS`, `Golden Shrine`, `Weather Flood` (6 resources), `Sun Shower` (1-day & multi-day), `henAwakeAt` (4 animal types), `Petal Blessed`, `Greenhouse Guru`, `Grease Lightning`, and `powerReadyAt` (8 skills × 3 ranks + wearables) PASS.

3. Release build with version bump (when ready to publish):
   ```powershell
   node scripts/build.js --version 1.5.51 --verify
   ```
   **Expected**: `src/meta.js`, `src/ui/panel-markup.js`, and `sunflower_land_auto_farmer.js` synced to `1.5.51` with 100% tests PASS.
