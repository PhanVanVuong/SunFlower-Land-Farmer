# Data Model: 015-love-island-combo-buttons

- **Hằng số mới trong `src/modules/love-island.js`**:
  - `LOVE_ISLAND_BUTTONS_HALF_SIZE = 10`
  - `LOVE_ISLAND_BUTTONS_STAND_PAD = 7`
  - `LOVE_ISLAND_BOULDER_COMBO_REACH = 46`
  - `LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_ENTER = 20`
  - `LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_EXIT = 17`
- **Trạng thái bổ sung trên `loveIslandTask`**:
  - `opportunisticButtons: boolean` — bật khi tạm rời Crowd game sang đứng Love Buttons ở ngưỡng `>= 20/25`, tắt khi `< 17/25`, đã nhận xong Love Buttons, đổi phòng hoặc quay về nông trại.
- **`ComboButtonTarget`**: `{ index: number, targetPos: { x: number, y: number }, unoccupied: boolean }`.
