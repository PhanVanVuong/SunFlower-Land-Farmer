# Research Notes: 016-social-visit-error-recovery

## Xác minh từ `src/features/game/lib/gameMachine.ts` (upstream `sunflower-land/sunflower-land`)
1. **`landToVisitNotFound`**:
   - Khi `loadLandToVisit` thất bại (như HTTP `500` ở `/visit/<id>`), máy trạng thái vào `landToVisitNotFound` và gán `visitorId: context.farmId`, `visitorState: context.state`, `state: EMPTY`.
   - Các event hợp lệ trong `landToVisitNotFound`: `VISIT` (`loadLandToVisit`) và `END_VISIT` (`playing` kèm `actions: "endVisit"`).
2. **`VISIT_EFFECT_STATES` (`helpingFarmFailed`, `cheeringFarmVisitingFailed`)**:
   - Event hợp lệ: `CONTINUE` (chuyển về `visiting`) hoặc `REFRESH` (chuyển về `visiting`).
   - Sau khi về `visiting`, gửi `END_VISIT` sẽ chuyển về `playing` trên farm nhà.
