/** Each game's picture (a CSS background), for its card on the Games page and its banner on the highscores. */
export const GAME_ART: Record<string, string> = {
	fastfood: "url('/assets/games/fastfood/ff-logo.png') center 40% / 70% no-repeat, url('/assets/games/fastfood/ff-bg-lobby.jpg') center / cover #0d344d",
	lostmonkey: "url('/assets/games/lostmonkey/lm-logo.png') center 45% / 55% no-repeat, url('/assets/games/lostmonkey/lm-story-a21.jpg') center / cover #0b3d1e",
	splashduel: "url('/assets/games/splashduel/sd-card.svg') center / cover #7fd0ff",
	splatarena: "url('/assets/games/splatarena/bb_lobby_logo.png') center 12% / auto 74% no-repeat, url('/assets/games/splatarena/bb_arena_1.png') center / cover #7fc4e8",
	lidodiving: "url('/assets/games/lidodiving/lido-card.png') center / cover #7fc4e8",
	snowstorm: "url('/assets/games/snowstorm/card.png') center / cover #a9d3ee"
};

/** What each game's points are. */
export const GAME_POINTS: Record<string, string> = {
	fastfood: 'Stars',
	lostmonkey: 'Points',
	splashduel: 'Rounds won',
	splatarena: 'Points',
	lidodiving: 'Points',
	snowstorm: 'Points'
};

/** Each game's name and picture for a link to it on Discord and the like (no svg: they do not show those). */
export const GAME_PREVIEWS: Record<string, { name: string; picture?: string }> = {
	fastfood: { name: 'Fast Food', picture: '/assets/games/fastfood/ff-logo.png' },
	lostmonkey: { name: 'Lost Monkey', picture: '/assets/games/lostmonkey/lm-story-a21.jpg' },
	splashduel: { name: 'Splash Duel' },
	splatarena: { name: 'Battle Ball', picture: '/assets/games/splatarena/bb_arena_1.png' },
	lidodiving: { name: 'Lido Diving', picture: '/assets/games/lidodiving/lido-card.png' },
	snowstorm: { name: 'SnowStorm', picture: '/assets/games/snowstorm/card.png' }
};
