# Data Model: Chuẩn hóa Khung Máy Trạng Thái Công Trình (`005-unified-building-task-runner`)

**Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

## 1. Building Task State (`task` object trong 4 module)

| Field | Type | Constraints / Semantics |
|-------|------|-------------------------|
| `stage` | `string` | Bước hiện tại trong vòng đời chuẩn (`open`, `tab`/`opened`, `select`, `act`/`buy`/`collect`/`compost`, `verify`, `close`) |
| `at` | `number` (epoch ms) | Mốc thời gian bắt đầu bước hiện tại (`Number.isFinite`); được làm mới bởi `taskAdvance()` và đóng băng bởi `taskGuardCaptcha()` |
| `captchaInterrupted` | `boolean \| undefined` | Đặt `true` khi CAPTCHA/hộp thoại chặn xuất hiện trong lúc task đang chạy; xóa sạch khi xác nhận state đổi hoặc sau xử lý hậu-CAPTCHA |
| `before` | `string \| number \| Array` | Snapshot trạng thái trước khi gửi lệnh, tạo bởi `taskSnapshotBefore()` và so sánh bằng `taskHasChanged()` |

## 2. Timeout Decision (`taskEvaluateTimeout` return value)

| Field / Value | Type | Constraints / Semantics |
|---------------|------|-------------------------|
| `action` | `"none" \| "recover" \| "recover-keep-pending" \| "stop"` | `"none"` nếu `now - task.at <= timeoutMs`; `"recover"` nếu quá hạn khi `!hasPendingAction && autoRecover`; `"recover-keep-pending"` nếu quá hạn khi `hasPendingAction && autoRecover`; `"stop"` nếu quá hạn khi `!autoRecover` |
| `elapsedMs` | `number` | `Math.max(0, now - task.at)` |
| `deferMs` | `number` | `30000` (cố định 30 giây khi `action` là `"recover"` hoặc `"recover-keep-pending"`, `0` trong các trường hợp khác) |

## 3. Building Task Integration Mapping

| Task | Module File | Pre-Send Stages | Pending / Verify Stage | Defer Map / Cooldown (30s) | Post-CAPTCHA Retry (`allowRetry`) |
|------|-------------|-----------------|------------------------|----------------------------|-----------------------------------|
| `saltTask` | `src/modules/salt-and-compost.js` | `open`, `tab`, `waitTab`, `select`, `waitEmpty`, `waitSelect`, `act`, `close` | `verify`, `ferm` | `nextSaltCheck` (`now + 30000`) + `saltDeferUntil` | `true` (ở `verify` khi state chưa đổi) |
| `compostTask` | `src/modules/salt-and-compost.js` | `open`, `close` | `collect`, `compost` | `compostRetry.set(task.name, now + 30000)` | `true` (lùi về `open` kiểm tra lại `building.producing`) |
| `cookingTask` | `src/modules/cooking.js` | `open`, `opened`, `select`, `selected`, `close` | `verify` (`hasPendingAction = Boolean(plan.pending)`) | `cookingNextCheck.set(task.kind, now + 30000)` | `!plan.pending` (không xóa journal/không gửi lặp khi có `pending`) |
| `seedBuyTask` | `src/modules/tools-and-seeds.js` | `open`, `select`, `buy`, `close` | `verify` (`hasPendingAction = true`) | `seedBuyRetry.set(task.name, now + 30000)` | `false` (tuyệt đối không tự bấm mua lại sau CAPTCHA) |

- **Storage impact**: Không thay đổi bất kỳ key `localStorage` / `sessionStorage` nào; bảo toàn hoàn toàn `cooking-plan-*` journal và tương thích ngược `parseSettingsBackup`.
