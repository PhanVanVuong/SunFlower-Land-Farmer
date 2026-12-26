# Quickstart Validation: Tính Toán Lại Thời Gian Chăm Gà & Đồng Bộ Lịch Vào Hen House

**Feature**: `007-fix-hen-care-schedule` | **Date**: 2026-12-26

## Prerequisites

- Node.js installed in workspace `e:\sunflower-land-famer`.
- Edits applied only under `src/modules/hen-house.js`, `src/core/runtime.js`, and `tests/`.

## Validation Commands

1. Run targeted Hen House & timer test suites directly:
   ```powershell
   node --test tests/wait-timers.test.cjs tests/hen-cure.test.cjs tests/hen-feed-mix.test.cjs tests/ui-settings.test.cjs
   ```
   **Expected**: All tests PASS covering:
   - `henAwakeAt` with `baseDurationMs === undefined` + `Bantam Shrine` / `Golden Shrine`
   - `henCareAt` with `animal.state === "ready"` while sleeping (banked claims / level-up after love #1)
   - `Gold Egg` parity (no care in `henSchedule` or `tickHen`, free feeding even when food toggles are off)
   - `henSchedule` parity for over-capacity chickens, food toggles, `reward.items`, `Oracle Syringe` / `Medic Apron`, and sleeping sick Bounty chickens
   - `tickHen._cooldownUntil` (0s delay after clean exit, 60s guard after skipped exit, reset in `stop()`)
   - `#hen-timing-status` format (`Mốc tiếp theo: Chăm/Thức lúc ... (còn ...).`)

2. Full bundle build, syntax check, and full regression suite:
   ```powershell
   node scripts/build.js --verify
   ```
   **Expected**: Exit code `0`, `node --check sunflower_land_auto_farmer.js` PASS, 100% tests in `tests/*.test.cjs` PASS.

3. Release build with version bump:
   ```powershell
   node scripts/build.js --version 1.5.52 --verify
   ```
   **Expected**: `src/meta.js`, `src/ui/panel-markup.js`, and `sunflower_land_auto_farmer.js` synced to `1.5.52` with 100% tests PASS.
