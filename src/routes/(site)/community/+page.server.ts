import { openPositions } from '#lib/server/applications.ts';
import { articlePage, photoPage } from '#lib/server/community.ts';
import { busyRooms, hotelOverview, searchCommunity, topAchievers } from '#lib/server/communityHub.ts';
import { upcomingEvents } from '#lib/server/events.ts';
import { onlineFriends } from '#lib/server/me.ts';
import { themeValues } from '#lib/server/themeSettings.ts';
import { themeName } from '#lib/theme.ts';
import { popularTags } from '#lib/server/userTags.ts';
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	// A theme can make /community the news, as on Origins (Theme settings → Community opens the news).
	if ((await themeValues())[themeName]?.community_news === '1') redirect(307, '/community/articles');

	const [search, news, rooms, top, tags, friends, rank, team, overview, photos, events] = await Promise.all([
		searchCommunity(url.searchParams.get('q') ?? ''),
		articlePage(1, '', 4),
		busyRooms(5),
		topAchievers(),
		popularTags(15),
		locals.user ? onlineFriends(locals.user.id, 8) : Promise.resolve([]),
		locals.user ? openPositions('rank', null) : Promise.resolve([]),
		locals.user ? openPositions('team', null) : Promise.resolve([]),
		hotelOverview(),
		photoPage(1, 4),
		// The next events, while the theme has the event calendar on (housekeeping: Theme settings).
		themeValues().then((values) => (values[themeName]?.events === '1' ? upcomingEvents(3) : null))
	]);

	return { search, query: (url.searchParams.get('q') ?? '').slice(0, 50), news: news.articles, rooms, top, tags, friends, vacancies: rank.length + team.length, overview, photos: photos.photos, events };
};
