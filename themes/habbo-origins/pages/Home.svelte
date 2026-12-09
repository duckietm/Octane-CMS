<script lang="ts">
	import { formatDate } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HomeData } from '#lib/theme.ts';

	/**
	 * habbo-origins' front page, as the Origins home: a banner, the welcome and three more sections each with its
	 * picture, a yellow block about the polls, the news on a torn paper, and a block about credits, the club, pets, furni
	 * and games. Every picture is a Theme setting.
	 */
	let { data }: { data: HomeData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const look = $derived(data.themeSettings['habbo-origins'] ?? {});
	const hotel = $derived(data.site.hotelName);

	type Article = { id: number; slug: string; title: string; image: string; summary?: string; date?: string | null };
	const articles = $derived((data.articles as Article[]).slice(0, 7));
	const date = (value: string | null | undefined) => (value ? formatDate(new Date(value), data.locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

	/** The credits block: a picture and a text each, the pictures alternately right and left. */
	const extras = $derived([
		{ image: look.section_image_5, side: 'ho-right', text: t('Credits buy furni and games in :hotel. Diamonds and duckets get you even more.', { hotel }) },
		{ image: look.section_image_6, side: 'ho-left', text: t('Join the club for exclusive furni, clothes and commands.') },
		{ image: look.pet_image, side: 'ho-right', text: t('Have you got a pet yet? Cuddly, loyal and almost brave enough to scare off intruders!') },
		{ image: look.furni_image, side: 'ho-right', text: t('Furni is what you put in your room to make it yours: from tables and teleporters to fridges and arcade machines.') },
		{ image: look.games_image, side: 'ho-left', text: t('Play games with your friends, or build your own and fill your room with players.') }
	]);
</script>

<svelte:head><title>{t('Welcome to :hotel!', { hotel })}</title></svelte:head>

{#if look.header_banner}
	<div class="ho-banner"><img src={look.header_banner} alt="" /></div>
{/if}

<div class="ho-home">
	<div class="ho-sections">
		<section class="ho-section">
			<h2 class="ho-title ho-title-big">{t('Welcome to :hotel!', { hotel })}</h2>
			{#if look.section_image_1}<img class="ho-section-image ho-right" src={look.section_image_1} alt="" />{/if}
			<p>{t(':hotel is a virtual hotel where you hang out with your friends, meet new people, decorate your own rooms and join all kinds of games and events.', { hotel })}</p>
		</section>

		<section class="ho-section">
			<h2 class="ho-title">{t('More than just a game')}</h2>
			{#if look.section_image_2}<img class="ho-section-image ho-left" src={look.section_image_2} alt="" />{/if}
			<p>{t('Build your own rooms and invite your friends over for a chat. There is plenty of furni to choose from to make every room your own.')}</p>
		</section>

		<section class="ho-section">
			<h2 class="ho-title">{t('Help and safety')}</h2>
			{#if look.section_image_3}<img class="ho-section-image ho-right" src={look.section_image_3} alt="" />{/if}
			<p>{t('Something wrong, or did someone break the rules? Use the help button in the hotel and a moderator will help you as soon as possible.')}</p>
			<p class="ho-note">
				{#if look.warning_image}<img class="ho-note-image" src={look.warning_image} alt="" />{/if}
				<span>{t("The help button is :hotel's emergency service: please only use it when you really need help.", { hotel })}</span>
			</p>
		</section>

		<section class="ho-section">
			<h2 class="ho-title">{t('Questions?')}</h2>
			{#if look.section_image_4}<img class="ho-section-image ho-right" src={look.section_image_4} alt="" />{/if}
			<p>{t('Most answers are in the help center: have a look there first.')} <a class="underline" href="/help-center/rules">{t('Help center')}</a></p>
		</section>

		<section class="ho-highlight ho-frame">
			<h2 class="ho-title">{t('Have your say')}</h2>
			{#if look.polling_image}<img class="ho-highlight-image" src={look.polling_image} alt="" />{/if}
			<p>{t(':hotel listens to its players: vote in the polls in the hotel and help decide what comes next. Events, competitions and polls every week, so keep an eye on the news!', { hotel })}</p>
		</section>
	</div>

	<div>
		<section class="ho-today" aria-labelledby="ho-today-title" style:--ho-paper-image={`url(${JSON.stringify(look.today_paper || '/themes/habbo-origins/today-paper.png')})`}>
			<h2 id="ho-today-title" class="ho-today-title">{t(':hotel Today', { hotel })}</h2>
			<div class="ho-today-list">
				{#each articles as article (article.id)}
					<article class="ho-article">
						<div>
							{#if article.date}<span class="ho-article-date">{date(article.date)} -</span>{/if}
							<a class="ho-article-title" href={`/community/article/${encodeURIComponent(article.slug)}`}>{article.title}</a>
						</div>
						{#if article.summary}<p>{article.summary}</p>{/if}
					</article>
				{:else}
					<p>{t('There is no news yet.')}</p>
				{/each}
			</div>
		</section>

		<section class="ho-credits ho-frame">
			{#each extras as extra, index (index)}
				<div class="ho-extra">
					{#if extra.image}<img class={['ho-section-image', extra.side]} src={extra.image} alt="" />{/if}
					<p>{extra.text}</p>
				</div>
			{/each}
		</section>
	</div>
</div>
