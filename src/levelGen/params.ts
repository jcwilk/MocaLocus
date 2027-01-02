/** Tunable parameters for the random corridor level (DR-263). Sizes are in 20-unit cells. */
export interface CorridorGenParams {
  /** Map size in cells, including the outer wall. */
  mapCols: number;
  mapRows: number;
  cellSize: number;
  /** Number of rooms placed (inclusive range). */
  roomCount: [number, number];
  /** Room width/height in cells (inclusive range). */
  roomSize: [number, number];
  /** Large irregular open caverns per map (DR-275/276); they count toward roomCount. */
  cavernCount: [number, number];
  /** Target cavern floor area relative to the average normal room area. */
  cavernAreaRatio: [number, number];
  /** Extra separation between caverns and other rooms, in addition to roomGap. */
  cavernExtraGap: number;
  /** Minimum width of one route from the start to the boss; 3 cells fits the boss. */
  bossRouteMinWidth: number;
  /** Empty cells kept between rooms. */
  roomGap: number;
  /** Corridor width in cells for normal passages (2 = 40 units, 3 = 60). */
  corridorWidth: [number, number];
  /** Chance a normal corridor is wide instead (DR-268). */
  wideCorridorChance: number;
  /** Wide corridor width in cells (4 = 80 units, 5 = 100). */
  wideCorridorWidth: [number, number];
  /** Chokepoint width in cells (2 = 40 units). */
  chokepointWidth: number;
  /** Minimum chokepoint passages. */
  chokepointCount: number;
  /** Minimum independent loops (extra connections beyond the spanning tree). */
  loopCount: number;
  /** Enemy clusters and enemies per cluster. */
  enemyClusters: number;
  enemiesPerCluster: number;
  /** Clusters are only placed in rooms at least this many path steps from the start. */
  enemyMinRoomSteps: number;
  /** Treasure spots (inclusive range). */
  treasureCount: [number, number];
  /** Boss room depth band as percentiles of room path distance from the start. */
  bossDepthBand: [number, number];
  /** Roaming support-leader groups per level (inclusive range). */
  groupCount: [number, number];
  /** Follower fighters per group. */
  followersPerGroup: number;
  /** Rooms in a group's patrol route. */
  groupRouteRooms: number;
  /** Breakable crates and cracked barriers placed in room corners (DR-273). */
  breakableRoomObjectCount: number;
  /** Breakable interior dividing walls that open shortcuts (DR-273). */
  breakableDividerCount: number;
  /** Width of the passage opened by a broken divider. */
  breakableDividerWidth: number;
  /** Maximum thickness of an interior wall that can become a divider. */
  breakableDividerMaxThickness: number;
  /** Minimum walking distance saved by opening a divider, in cells. */
  breakableDividerFallbackMaxThickness: number;
  breakableDividerMinSaving: number;
  /** Generation attempts before falling back to the best attempt. */
  maxAttempts: number;
}

export const CORRIDOR_GEN_PARAMS: CorridorGenParams = {
  mapCols: 64,
  mapRows: 48,
  cellSize: 20,
  roomCount: [7, 9],
  roomSize: [6, 11],
  cavernCount: [1, 2],
  cavernAreaRatio: [3.5, 4.5],
  cavernExtraGap: 2,
  bossRouteMinWidth: 3,
  roomGap: 2,
  corridorWidth: [2, 3],
  wideCorridorChance: 1 / 6,
  wideCorridorWidth: [4, 5],
  chokepointWidth: 2,
  chokepointCount: 3,
  loopCount: 2,
  enemyClusters: 2,
  enemiesPerCluster: 1,
  enemyMinRoomSteps: 2,
  treasureCount: [0, 3],
  bossDepthBand: [0.6, 0.9],
  groupCount: [1, 2],
  followersPerGroup: 3,
  groupRouteRooms: 3,
  breakableRoomObjectCount: 3,
  breakableDividerCount: 2,
  breakableDividerWidth: 3,
  breakableDividerMaxThickness: 3,
  breakableDividerFallbackMaxThickness: 5,
  breakableDividerMinSaving: 6,
  maxAttempts: 40,
};
