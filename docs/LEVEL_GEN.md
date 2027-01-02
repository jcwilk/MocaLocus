# Random corridor levels (v0.2.37)

Each play of **Corridors** builds a new layout from a seed (DR-263). The seed is kept in the URL as `&seed=<n>`:

- `?scenario=corridors&seed=7` reproduces the same layout.
- `?scenario=corridors` without a seed generates one and writes it with `history.replaceState`.
- Picking **Corridors** on the start screen generates a new seed and adds it with `history.pushState`.
- Restarting after victory or defeat generates a new seed and updates the URL with `replaceState`.

All tunable numbers are in `src/levelGen/params.ts` (`CORRIDOR_GEN_PARAMS`). Sizes are in 20-unit cells.

| Param | Default | Meaning |
|---|---|---|
| `mapCols`, `mapRows` | 64, 48 | Map size in cells (1280 x 960 units), including the outer wall |
| `cellSize` | 20 | World units per cell |
| `roomCount` | [7, 9] | Rooms placed |
| `roomSize` | [6, 11] | Room width; height uses up to 9 |
| `cavernCount` | [1, 2] | Large irregular open caverns per Corridors map; included in `roomCount` (DR-275/276) |
| `cavernAreaRatio` | [3.5, 4.5] | Cavern floor area relative to the average normal room on that map; also more than twice the largest normal room |
| `cavernExtraGap` | 2 | Additional empty cells between a cavern's bounding box and other rooms |
| `bossRouteMinWidth` | 3 | Minimum corridor width on one route from the start to the boss (60 units fits the boss) |
| `roomGap` | 2 | Empty cells kept between rooms |
| `corridorWidth` | [2, 3] | Normal corridor width (40-60 units); most corridors use this (DR-268) |
| `wideCorridorChance` | 1/6 | Chance a normal corridor is wide instead |
| `wideCorridorWidth` | [4, 5] | Wide corridor width (80-100 units) |
| `chokepointWidth` | 2 | Chokepoint width (40 units) |
| `chokepointCount` | 3 | Minimum chokepoint passages (sometimes one more) |
| `loopCount` | 2 | Minimum extra connections beyond the spanning tree |
| `enemyClusters`, `enemiesPerCluster` | 2, 1 | Existing idle small enemies placed by cluster (3 before v0.2.39) |
| `groupCount` | [1, 2] | Roaming support-leader groups per level (v0.2.39) |
| `followersPerGroup` | 3 | Follower fighters per leader |
| `groupRouteRooms` | 3 | Rooms in a group patrol route |
| `enemyMinRoomSteps` | 2 | Clusters stay at least this many connections from the start room |
| `treasureCount` | [0, 3] | Treasure spots placed in non-start rooms (data only) |
| `bossDepthBand` | [0.6, 0.9] | Boss room chosen within this percentile band of walking distance from the start, never the deepest room (data only) |
| `breakableRoomObjectCount` | 3 | Breakable crates and cracked barriers in closed room corners, starting with the boss room (DR-273) |
| `breakableDividerCount` | 2 | Breakable interior dividing walls between open areas that become shortcuts (DR-273) |
| `breakableDividerWidth` | 3 | Width of the passage opened by destroying a divider; 60 units fits the boss |
| `breakableDividerMaxThickness` | 3 | Maximum thickness of an interior wall eligible to become a breakable divider |
| `breakableDividerFallbackMaxThickness` | 5 | Fallback maximum thickness when a map has too few aligned thin walls |
| `breakableDividerMinSaving` | 6 | Minimum walking distance a divider shortcut must save |
| `maxAttempts` | 40 | Retries with derived seeds if a layout misses the loop/chokepoint targets |

Since v0.2.48 (DR-275/276), each Corridors seed places one or two large caverns before the smaller normal rooms. Each cavern grows outward from its center into an irregular, connected shape, with a clear central 7x7 area. Corridors connect the caverns to the rest of the map, mostly at the existing narrow widths, retaining loops and chokepoints. Leader packs can patrol through caverns. The Arena is unchanged.

After the boss room is selected, one route from the start is widened where necessary to at least `bossRouteMinWidth`. If this removes chokepoints below the minimum, replacement chokepoints are placed on other corridors. A layout is retried if widening would move the boss outside its depth band.

The start room is the normal room nearest the bottom-left corner. Rooms are joined by a minimum spanning tree of L-shaped corridors, then extra short connections add loops.

Since v0.2.47 (DR-273), each seed deterministically places light, cracked breakable objects: only the boss magma burst turns them into walkable rubble, removing their collision in the same step; all other cavern walls remain solid, and every room can be reached without breaking anything.

Debug view: add `&hitboxes` to draw the planned boss room (purple ring) and treasure spots (gold diamonds). Neither is a gameplay marker. Since v0.2.38 the boss spawns in the boss room and treasures are placed at the treasure spots.

Since v0.2.39, spawn placement separates every spawned thing (hero, allies, boss, idle enemies, leaders, followers, treasures) by at least the sum of their body radii plus a small gap. Allies following the hero on Corridors use spaced follow slots along the hero's recent path, and while following they are kept off the hero and apart from each other.
