# The achievements of SnowStorm

SnowStorm on the website counts for the three official achievements, of ten levels each: matches won (`SnowStormWin_`),
snowballs that hit an opponent (`SnowStormHit_`) and hits in a match that was won (`SnowStormThrow_`). The underscore
belongs to the name: the badges are `ACH_SnowStormWin_1` to `_10`. The hotel keeps the progress and gives the badges and
duckets: at once to a player in the hotel, to others at their next login.

Polaris adds them by itself (migration `V20261230100000`), archives the three this website had before
(`SnowStormPlayed`, `SnowStormWinner`, `SnowStormKnockout`) and takes the matches won over: skip step 1 there.

1. Run `achievements.sql` on the hotel's database, once.
2. Put the badges and texts in the client, from the folder of the website (`en` or `nl`):
   `node tools/snowstorm-achievements.mjs <badge folder> <ExternalTexts.json> en`
3. Restart the emulator, or save any achievement in the housekeeping (that reloads them all).

Until step 1 is done SnowStorm works as before, without achievements. What counts: matches played to the end that
count in the highscores too (at most 30 a day), never those of who stood still or left.

Battle Ball needs nothing: it counts for the hotel's own `BattleBallPlayer`, `BattleBallWinner` and
`BattleBallTilesLocked`.
