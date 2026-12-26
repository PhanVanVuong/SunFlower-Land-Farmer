# Contract: Chicken Feed Unit Cost & Capacity Rules

**Feature**: `005-fix-hen-bulk-loop`
**Source Verified**: `sunflower-land/sunflower-land` (`main` — `animals.ts`, `bumpkinSkills.ts`, `buyAnimal.ts`)

## 1. Multiplier Table (`henFeedUnitCost`)

| Source | Condition | Multiplier |
| --- | --- | --- |
| `Fat Chicken` | Placed (`coordinates !== undefined`) on any of 4 collectible surfaces | `× 0.9` |
| `Cluckulator` | Placed (`coordinates !== undefined`) on any of 4 collectible surfaces | `× 0.75` |
| `Efficient Feeding` | `henSkillLevel(game.bumpkin?.skills, "Efficient Feeding")` ∈ `{1, 2, 3}` | `[0.95, 0.94, 0.925][lvl - 1]` |
| `Clucky Grazing` | `henSkillLevel(game.bumpkin?.skills, "Clucky Grazing")` ∈ `{1, 2, 3}` | `[0.75, 0.65, 0.5][lvl - 1]` |
| `Sheepwise Diet` | `henSkillLevel(game.bumpkin?.skills, "Sheepwise Diet")` ∈ `{1, 2, 3}` | `[1.5, 1.55, 1.65][lvl - 1]` |
| `Cow-Smart Nutrition` | `henSkillLevel(game.bumpkin?.skills, "Cow-Smart Nutrition")` ∈ `{1, 2, 3}` | `[1.5, 1.55, 1.65][lvl - 1]` |
| `Swill Savvy` | `henSkillLevel(game.bumpkin?.skills, "Swill Savvy")` ∈ `{1, 2, 3}` | `[1.5, 1.55, 1.65][lvl - 1]` |
| `Chonky Feed` | `henSkillLevel(game.bumpkin?.skills, "Chonky Feed")` ∈ `{1, 2, 3}` | `[1.5, 1.75, 2][lvl - 1]` |
| `Bantam Shrine` | Placed on any of 4 surfaces AND `!removedAt` AND `createdAt + 7*86400000 + (extendedMs || 0) > now` | `× 0.95` |
| `Honey Treat` | `animal?.feedBuff?.name === "Honey Treat"` | `× 0.75` |

## 2. Floating-Point Comparison Tolerance

- Inventory check: `Number(game.inventory?.[fav] || 0) + 1e-9 >= unitCost`

## 3. Capacity & Over-Capacity Lock Contract (`henFeedableIds`)

- Capacity: reuse `henCapacity(game)` (`10 + (level - 1) * 5 + (hasCoop ? 5 * level : 0)` across all 4 surfaces).
- Lock order when `animals.length > capacity`: sort ascending by `Number(animal.createdAt || 0)` then insertion index; lock the first `animals.length - capacity` oldest animals; return the remaining newest `capacity` IDs.
