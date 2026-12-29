# Research Notes: 014-delivery-game-ui

## Ground Truth từ mã nguồn game (`sunflower-land/sunflower-land`)
1. **`OrderCard.tsx`**:
   - Card hiển thị: góc trên phải có `delivery_heart.webp` khi `hasOrderRequirements` và chưa giao; giữa card có `<NPCIcon parts={NPC_WEARABLES[npcName]} />` bên trái và danh sách icon vật phẩm yêu cầu bên phải; thanh đáy màu xanh lá chứa `SUNNYSIDE.icons.confirm` khi đã giao, hoặc thanh vàng cam chứa số thưởng + icon (`coinsImg`, `flower_token.webp`, hoặc `ITEM_DETAILS[chapterTicket].image`).
   - Khi chọn card, hiển thị 4 góc chọn `selectBoxTL/TR/BL/BR`.
2. **`NPC.tsx` & `animations.ts` & `tokenUriBuilder.ts`**:
   - `NPCIcon` tải một ảnh duy nhất dạng animated WebP: `https://animations.sunflower-land.com/animated_webp/0_v1_<slotIds>/idle-small`, với fallback `assets/npcs/silhouette.webp`.
   - Đã tính chính xác 24 chuỗi `0_v1_...` từ `src/lib/npcs.ts` + `src/features/game/types/bumpkin.ts` và xác nhận HTTP `200 OK` (`image/webp`, ~1.3–2.3 KB/NPC) trên `animations.sunflower-land.com`.
3. **`chapters.ts` & `images.ts`**:
   - `Salt Awakening`: `2026-05-04T00:00:00.000Z` .. `2026-08-03T00:00:00.000Z` → `Salt Rock` (`assets/icons/salt_rock_ticket.webp`).
   - `Ascension Age`: `2026-08-03T00:00:00.000Z` .. `2026-11-02T00:00:00.000Z` → `Shiny Feather` (`assets/icons/shiny_feather.webp`).
   - `Cave Dwellers`: `2026-11-02T00:00:00.000Z` .. `2027-02-01T00:00:00.000Z` → `Duende Cap` (`assets/icons/beetle_wing.webp`).
4. **Asset đã xác nhận tồn tại cục bộ (`assets/` & `assets/sunnyside.ts`)**:
   - `game-assets/icons/confirm.png`
   - `raw/icons/delivery_heart.webp`
   - `raw/icons/red_medal_short.webp`
   - `raw/npcs/silhouette.webp`
   - `raw/icons/beetle_wing.webp`
   - `raw/icons/shiny_feather.webp`
   - `raw/icons/salt_rock_ticket.webp`
