# Module Contract: 015-love-island-combo-buttons

- `countLoveButtonsPressed(round, now?: number): number` — trả về số nút duy nhất đang được nhấn trong `[0..buttons.length - 1]`.
- `pickLoveBoulderButtonTarget(buttonsRound, playerPos, myFarmId?): { index, targetPos, unoccupied } | null` — trả về nút tốt nhất nằm trong tầm đập Love Boulder (`<= 46px` từ `(620, 362)`) và trên ô đi được; ưu tiên giữ nút trống đang đứng → nút trống gần nhất trong tầm đập → giữ nút đang đứng → nút có người gần nhất trong tầm đập.
- `shouldSwitchLoveIslandServer(gameName, playerCount, stalledMs?: number, needButtonsCrowd?: boolean): boolean` — khi `needButtonsCrowd === true`, yêu cầu `playerCount >= 15` ngay cả với `love_boulder` / `love_kraken`.
