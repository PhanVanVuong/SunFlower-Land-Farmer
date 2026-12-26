# Quickstart Validation: Tính Chuẩn Tổng Thức Ăn Cả Lượt Cho Gà Ăn & Phục Hồi An Toàn

**Feature**: `008-fix-hen-batch-feed` | **Date**: 2026-12-26

## Prerequisites

- Node.js installed in workspace `e:\sunflower-land-famer`.
- Edits applied only in `src/modules/hen-house.js` and `tests/hen-feed-mix.test.cjs`.

## Validation Commands

1. Run targeted Hen House feed & mix test suite:
   ```powershell
   node --test tests/hen-feed-mix.test.cjs
   ```
   **Expected**: All tests PASS including:
   - `henXpUntilReady` (Lv0..15 + Lv15 max cycle 320)
   - `henFeedBatchSize` & `henFeedBatchCost` (Lv5 `Hay x1.425` vs `0.93` opens mixer; Lv10+ `80 XP`; `Chonky Feed`, `Pig Onesie`, `Mud`)
   - Safe `try/catch` dispatch fallback on `Player does not have enough Hay` (1st throw opens mixer without crashing or hanging 20s; 2nd throw skips cleanly; non-shortfall error skips cleanly)

2. Full bundle build, syntax check, and full regression suite:
   ```powershell
   node scripts/build.js --verify
   ```
   **Expected**: Exit code `0`, `node --check sunflower_land_auto_farmer.js` PASS, 100% tests in `tests/*.test.cjs` PASS.

3. Release build with version bump:
   ```powershell
   node scripts/build.js --version 1.5.53 --verify
   ```
   **Expected**: `src/meta.js`, `src/ui/panel-markup.js`, and `sunflower_land_auto_farmer.js` synced to `1.5.53` with 100% tests PASS.
