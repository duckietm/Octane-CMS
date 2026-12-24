<script lang="ts">
	import { page } from '$app/state';
	import { GAME_PREVIEWS } from '#lib/games/art.ts';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * What Discord, WhatsApp and the like show for a link to the site: title, text and picture. For every theme (the
	 * themes keep their own <title>). Pictures get their full address: those services do not fill one in. Not on a
	 * player's own pages, the game client or pages with a one-time link.
	 */
	const t = useTranslator();
	const path = $derived(page.url.pathname);
	const shown = $derived(page.status === 200 && !!page.data.site && !/^\/(user|game|housekeeping|auth|verify-mail|reset-password|two-factor-challenge|banned|shop)(\/|$)/.test(path));
	const hotel = $derived(String(page.data.site?.hotelName ?? ''));
	const plain = (text: string) => text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
	const address = (picture: string) => (/^https?:\/\//.test(picture) ? picture : new URL(picture.startsWith('/') ? picture : `/storage/${picture}`, page.url.origin).href);

	const article = $derived(path.startsWith('/community/article/') ? (page.data.article as { title: string; shortStory: string; image: string | null } | undefined) : undefined);
	const game = $derived(GAME_PREVIEWS[/^\/games\/([a-z]+)$/.exec(path)?.[1] ?? '']);
	const inGames = $derived(/^\/games(\/|$)/.test(path));
	const title = $derived(article?.title ?? (game ? `${game.name} - ${hotel}` : inGames ? `${t()('Games')} - ${hotel}` : path === '/' ? hotel : ''));
	// Another page has no og:title: its own <title> is shown then.
	const text = $derived(plain(article?.shortStory ?? (inGames ? t()('Play a quick game against other players, or against robots.') : t()('Create your avatar, make friends, chat and build rooms in :hotel.', { hotel }))));
	const large = $derived(article?.image || game?.picture || page.data.site?.header || '');
	const picture = $derived(large || page.data.site?.logo || '');
</script>

<svelte:head>
	{#if shown}
		<meta property="og:site_name" content={hotel} />
		<meta property="og:type" content={article ? 'article' : 'website'} />
		{#if title}<meta property="og:title" content={title} />{/if}
		<meta property="og:description" content={text} />
		{#if inGames || path === '/'}<meta name="description" content={text} />{/if}
		{#if picture}<meta property="og:image" content={address(picture)} />{/if}
		<meta name="twitter:card" content={large ? 'summary_large_image' : 'summary'} />
	{/if}
</svelte:head>
