# Quickstart Validation Guide: Fix Hen Bulk Mixer Loop

**Feature**: `005-fix-hen-bulk-loop`

## 1. Automated Verification

```powershell
node scripts/build.js --version 1.5.50 --verify
```

**Expected outcome**:
- Exit code `0`, `node --check sunflower_land_auto_farmer.js` PASS.
- Toàn bộ unit test trong `tests/*.test.cjs` PASS 100%, gồm các kịch bản mới trong `tests/hen-feed-mix.test.cjs`:
  1. `henFeedUnitCost` tính chính xác kết hợp NFT (`Fat Chicken`, `Cluckulator`), `Bantam Shrine` còn hạn / hết hạn, `Honey Treat`, và 6 Bumpkin Skills rank 1–3 (`Efficient Feeding`, `Clucky Grazing`, `Sheepwise Diet`, `Cow-Smart Nutrition`, `Swill Savvy`, `Chonky Feed`).
  2. Gà cần `Mixed Grain` với kho `0.68` + `Fat Chicken` + `Cluckulator` (`unitCost = 0.675`) → nhánh Phaser cho ăn trực tiếp (`animal.fed`), **0 lần** mở máy trộn.
  3. Khi `Bulk Mixer` hiển thị `All requests covered`, `tickHenMix` đánh dấu `task.bulkCovered.add(mix.item)` và đóng modal → nhịp tiếp theo `tickHen` gửi thẳng `animal.fed` rồi xóa `bulkCovered` sau khi xác nhận (không lặp vô hạn).
  4. `henFeedableIds` tính đúng `Chicken Coop × level` và khóa các con gà cũ nhất theo `createdAt` khi quá sức chứa.

## 2. In-Game Smoke Verification (Tampermonkey)

1. Cập nhật `sunflower_land_auto_farmer.js` lên `v1.5.50`.
2. Vào Hen House khi kho có lượng thức ăn lẻ `< 1` (vd `0.68 Mixed Grain`) nhưng đủ cho gà ăn nhờ buff NFT/Skill.
3. Xác nhận bot cho gà ăn thẳng luôn, không còn log lặp `thiếu Mixed Grain (cần 4)` hay mở tab `Bulk Mixer` gặp `All requests covered`.
