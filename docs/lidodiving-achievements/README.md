# The achievements of Lido Diving

Lido Diving on the website has three achievements of ten levels each: dives (`LidoDivingPlayed`), dives the jury gave
8 points or more (`LidoDivingGreat`) and dives with all seven tricks in them (`LidoDivingTricks`). The hotel keeps the
progress and gives the badges and duckets: at once to a player in the hotel, to others at their next login.

1. Run `achievements.sql` on the hotel's database, once.
2. Put the badges and texts in the client, from the folder of the website (`en` or `nl`):
   `node tools/lidodiving-achievements.mjs <badge folder> <ExternalTexts.json> en`
3. Restart the emulator, or save any achievement in the housekeeping (that reloads them all).

Until step 1 is done Lido Diving works as before, without achievements. What counts: dives that count in the
highscores too (at most 30 a day), never just falling off the board.
