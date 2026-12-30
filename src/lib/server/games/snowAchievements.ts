/**
 * What a match of SnowStorm counts for in the official achievements: the win, the snowballs that hit, and the hits of
 * a match that was won. The underscore belongs to the names: the badges are ACH_SnowStormWin_1 and so on.
 */
export const snowAchievements = (won: boolean, hits: number): Record<string, number> => ({ SnowStormWin_: won ? 1 : 0, SnowStormHit_: hits, SnowStormThrow_: won ? hits : 0 });
