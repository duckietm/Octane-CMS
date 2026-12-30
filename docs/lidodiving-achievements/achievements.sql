-- The achievements of Lido Diving on the website: dives, great dives (8 points or more), dives with all seven tricks.
-- Run once on the hotel's database, then reload the achievements (housekeeping) or restart the emulator.
-- Running it again changes nothing. reward_type 0 are duckets: change the amounts here or in the housekeeping.

INSERT INTO `achievements` (`name`, `category`, `level`, `reward_amount`, `reward_type`, `points`, `progress_needed`)
SELECT rows_to_add.* FROM (
    SELECT 'LidoDivingPlayed' AS `name`, 'games' AS `category`, 1 AS `level`, 5 AS `reward_amount`, 0 AS `reward_type`, 5 AS `points`, 1 AS `progress_needed`
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 2, 10, 0, 5, 5
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 3, 15, 0, 10, 10
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 4, 20, 0, 15, 25
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 5, 25, 0, 20, 50
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 6, 30, 0, 25, 100
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 7, 35, 0, 30, 200
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 8, 40, 0, 35, 400
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 9, 45, 0, 40, 700
    UNION ALL SELECT 'LidoDivingPlayed', 'games', 10, 50, 0, 45, 1000
) AS rows_to_add
WHERE NOT EXISTS (SELECT 1 FROM `achievements` WHERE `name` = 'LidoDivingPlayed');

INSERT INTO `achievements` (`name`, `category`, `level`, `reward_amount`, `reward_type`, `points`, `progress_needed`)
SELECT rows_to_add.* FROM (
    SELECT 'LidoDivingGreat' AS `name`, 'games' AS `category`, 1 AS `level`, 5 AS `reward_amount`, 0 AS `reward_type`, 5 AS `points`, 1 AS `progress_needed`
    UNION ALL SELECT 'LidoDivingGreat', 'games', 2, 10, 0, 5, 3
    UNION ALL SELECT 'LidoDivingGreat', 'games', 3, 15, 0, 10, 10
    UNION ALL SELECT 'LidoDivingGreat', 'games', 4, 20, 0, 15, 20
    UNION ALL SELECT 'LidoDivingGreat', 'games', 5, 25, 0, 20, 40
    UNION ALL SELECT 'LidoDivingGreat', 'games', 6, 30, 0, 25, 75
    UNION ALL SELECT 'LidoDivingGreat', 'games', 7, 35, 0, 30, 150
    UNION ALL SELECT 'LidoDivingGreat', 'games', 8, 40, 0, 35, 250
    UNION ALL SELECT 'LidoDivingGreat', 'games', 9, 45, 0, 40, 400
    UNION ALL SELECT 'LidoDivingGreat', 'games', 10, 50, 0, 45, 600
) AS rows_to_add
WHERE NOT EXISTS (SELECT 1 FROM `achievements` WHERE `name` = 'LidoDivingGreat');

INSERT INTO `achievements` (`name`, `category`, `level`, `reward_amount`, `reward_type`, `points`, `progress_needed`)
SELECT rows_to_add.* FROM (
    SELECT 'LidoDivingTricks' AS `name`, 'games' AS `category`, 1 AS `level`, 5 AS `reward_amount`, 0 AS `reward_type`, 5 AS `points`, 1 AS `progress_needed`
    UNION ALL SELECT 'LidoDivingTricks', 'games', 2, 10, 0, 5, 3
    UNION ALL SELECT 'LidoDivingTricks', 'games', 3, 15, 0, 10, 5
    UNION ALL SELECT 'LidoDivingTricks', 'games', 4, 20, 0, 15, 10
    UNION ALL SELECT 'LidoDivingTricks', 'games', 5, 25, 0, 20, 20
    UNION ALL SELECT 'LidoDivingTricks', 'games', 6, 30, 0, 25, 35
    UNION ALL SELECT 'LidoDivingTricks', 'games', 7, 35, 0, 30, 60
    UNION ALL SELECT 'LidoDivingTricks', 'games', 8, 40, 0, 35, 100
    UNION ALL SELECT 'LidoDivingTricks', 'games', 9, 45, 0, 40, 150
    UNION ALL SELECT 'LidoDivingTricks', 'games', 10, 50, 0, 45, 250
) AS rows_to_add
WHERE NOT EXISTS (SELECT 1 FROM `achievements` WHERE `name` = 'LidoDivingTricks');
