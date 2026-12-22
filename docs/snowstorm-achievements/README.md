# The achievements of SnowStorm

SnowStorm on the website has three achievements of ten levels each: matches played (`SnowStormPlayed`), matches won
(`SnowStormWinner`) and opponents put in the snow (`SnowStormKnockout`). The hotel keeps the progress and gives the
badges and duckets: at once to a player in the hotel, to others at their next login.

1. Run `achievements.sql` on the hotel's database, once.
2. Put the badges and texts in the client, from the folder of the website (`en` or `nl`):
   `node tools/snowstorm-achievements.mjs <badge folder> <ExternalTexts.json> en`
3. Restart the emulator, or save any achievement in the housekeeping (that reloads them all).

Until step 1 is done SnowStorm works as before, without achievements. What counts: matches played to the end that
count in the highscores too (at most 30 a day), never those of who stood still or left.

Battle Ball needs nothing: it counts for the hotel's own `BattleBallPlayer`, `BattleBallWinner` and
`BattleBallTilesLocked`.
