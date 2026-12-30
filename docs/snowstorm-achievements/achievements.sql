-- The official achievements of SnowStorm: matches won, snowballs that hit, and hits in a match that was won.
-- Run once on the hotel's database, then reload the achievements (housekeeping) or restart the emulator.
-- Running it again changes nothing. reward_type 0 are duckets: change the amounts here or in the housekeeping.
-- Polaris has them by itself (migration V20261230100000): it needs none of this.

INSERT INTO `achievements` (`name`, `category`, `level`, `reward_amount`, `reward_type`, `points`, `progress_needed`)
SELECT rows_to_add.* FROM (
    SELECT 'SnowStormWin_' AS `name`, 'games' AS `category`, 1 AS `level`, 5 AS `reward_amount`, 0 AS `reward_type`, 5 AS `points`, 5 AS `progress_needed`
    UNION ALL SELECT 'SnowStormWin_', 'games', 2, 10, 0, 5, 25
    UNION ALL SELECT 'SnowStormWin_', 'games', 3, 15, 0, 10, 100
    UNION ALL SELECT 'SnowStormWin_', 'games', 4, 20, 0, 15, 400
    UNION ALL SELECT 'SnowStormWin_', 'games', 5, 25, 0, 20, 1000
    UNION ALL SELECT 'SnowStormWin_', 'games', 6, 30, 0, 25, 2000
    UNION ALL SELECT 'SnowStormWin_', 'games', 7, 35, 0, 30, 4000
    UNION ALL SELECT 'SnowStormWin_', 'games', 8, 40, 0, 35, 6000
    UNION ALL SELECT 'SnowStormWin_', 'games', 9, 45, 0, 40, 8000
    UNION ALL SELECT 'SnowStormWin_', 'games', 10, 50, 0, 45, 10000
) AS rows_to_add
WHERE NOT EXISTS (SELECT 1 FROM `achievements` WHERE `name` = 'SnowStormWin_');

INSERT INTO `achievements` (`name`, `category`, `level`, `reward_amount`, `reward_type`, `points`, `progress_needed`)
SELECT rows_to_add.* FROM (
    SELECT 'SnowStormHit_' AS `name`, 'games' AS `category`, 1 AS `level`, 5 AS `reward_amount`, 0 AS `reward_type`, 5 AS `points`, 5 AS `progress_needed`
    UNION ALL SELECT 'SnowStormHit_', 'games', 2, 10, 0, 5, 50
    UNION ALL SELECT 'SnowStormHit_', 'games', 3, 15, 0, 10, 500
    UNION ALL SELECT 'SnowStormHit_', 'games', 4, 20, 0, 15, 5000
    UNION ALL SELECT 'SnowStormHit_', 'games', 5, 25, 0, 20, 15000
    UNION ALL SELECT 'SnowStormHit_', 'games', 6, 30, 0, 25, 30000
    UNION ALL SELECT 'SnowStormHit_', 'games', 7, 35, 0, 30, 60000
    UNION ALL SELECT 'SnowStormHit_', 'games', 8, 40, 0, 35, 100000
    UNION ALL SELECT 'SnowStormHit_', 'games', 9, 45, 0, 40, 150000
    UNION ALL SELECT 'SnowStormHit_', 'games', 10, 50, 0, 45, 200000
) AS rows_to_add
WHERE NOT EXISTS (SELECT 1 FROM `achievements` WHERE `name` = 'SnowStormHit_');

INSERT INTO `achievements` (`name`, `category`, `level`, `reward_amount`, `reward_type`, `points`, `progress_needed`)
SELECT rows_to_add.* FROM (
    SELECT 'SnowStormThrow_' AS `name`, 'games' AS `category`, 1 AS `level`, 5 AS `reward_amount`, 0 AS `reward_type`, 5 AS `points`, 5 AS `progress_needed`
    UNION ALL SELECT 'SnowStormThrow_', 'games', 2, 10, 0, 5, 50
    UNION ALL SELECT 'SnowStormThrow_', 'games', 3, 15, 0, 10, 500
    UNION ALL SELECT 'SnowStormThrow_', 'games', 4, 20, 0, 15, 5000
    UNION ALL SELECT 'SnowStormThrow_', 'games', 5, 25, 0, 20, 15000
    UNION ALL SELECT 'SnowStormThrow_', 'games', 6, 30, 0, 25, 30000
    UNION ALL SELECT 'SnowStormThrow_', 'games', 7, 35, 0, 30, 60000
    UNION ALL SELECT 'SnowStormThrow_', 'games', 8, 40, 0, 35, 100000
    UNION ALL SELECT 'SnowStormThrow_', 'games', 9, 45, 0, 40, 150000
    UNION ALL SELECT 'SnowStormThrow_', 'games', 10, 50, 0, 45, 200000
) AS rows_to_add
WHERE NOT EXISTS (SELECT 1 FROM `achievements` WHERE `name` = 'SnowStormThrow_');
