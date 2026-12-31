# Research Notes: 015-love-island-combo-buttons

## Cơ chế xác minh từ `sunflower-land/sunflower-land`
1. **Love Buttons (`loveIsland.ts` & `LoveIslandScene.ts`)**:
   - `LOVE_BUTTONS_COUNT = 25`, rải khắp đảo (đường phía bắc cạnh Love Boulder, cầu gỗ gần Love Kraken, khu trung tâm, phía nam).
   - `LOVE_BUTTONS_HALF_SIZE = 10` (vùng nhấn `20×20px` quanh tâm ô nút `(tx*16+8, ty*16+8)`).
   - Khi đủ `25/25`, mọi người chơi có `wasStanding` (`round.solvers[id] || myButton !== -1 || now < myHold.until`) đều nhận thưởng — đứng chung nút với người khác vẫn được tính thưởng.
2. **Love Boulder (`LoveIslandScene.ts`)**:
   - `LOVE_BOULDER_SPOT = { x: 620, y: 362 }`, `BOULDER_REACH = 50px`.
   - Đứng tại điểm vừa nằm trong `[bx-7, bx+7] × [by-7, by+7]` vừa cách `(620, 362)` tối đa `46px` cho phép vừa nhấn nút vừa đập đá đồng thời.
3. **Love Kraken (`LoveIslandScene.ts` & `loveKraken.ts`)**:
   - `castOrReelKraken()` luôn gọi `walkToKrakenSpot()` kéo nhân vật về 1 trong 8 điểm cố định trên cầu gỗ (`x: 341..356, y: 554..568`); bấm phím di chuyển khi đang câu sẽ hủy câu cá. Vì vậy kết hợp bằng cách nhảy tranh thủ sang Love Buttons khi tiến độ đạt `>= 20/25` (trừ khi `round.caught`).
