<script lang="ts">
	import '../css/hubbo-news.css';
	import { enhance } from '$app/forms';
	import { page as current } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TagsData, TagsForm } from '#lib/theme.ts';
	import { backgroundImage } from '../components/prime';
	import { NEWS_ARTWORK, pageHref, profileHref } from '../components/community-1';

	/**
	 * Player tags (no Prime original: drawn with the Prime newsroom panels): find players by tag, the tag fight,
	 * my tags (add, remove) and the popular tags.
	 */
	let { data, form }: { data: TagsData; form: TagsForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=2&gesture=sml`;
	const tagHref = (tag: string) => `/community/tags?tag=${encodeURIComponent(tag)}`;
	const href = (target: number) => pageHref(current.url, target);

	// The fight plays its animation (start, fight, result) before showing who won.
	let stage = $state<'idle' | 'fighting' | 'done'>('idle');
	const fight = $derived(form && 'fight' in form ? form.fight : null);
	const fightImage = $derived(stage === 'fighting' ? 'fight' : stage === 'done' && fight ? (fight.winner === 'first' ? 'first-wins' : fight.winner === 'second' ? 'second-wins' : 'start') : 'start');
	const players = (count: number) => {
		const [one, many] = t(':count user|:count users').split('|');
		return (count === 1 ? one : (many ?? ':count users')).replace(':count', String(count));
	};
</script>

<svelte:head><title>{t('Tags')} - {hotel}</title></svelte:head>

<div class="hp-news-bg"></div>
<div class="hp-news-wrap hp-news-stack hp-prime-page">
	<section class="hp-news-hero hp-news-card-shell">
		<div class="hp-news-hero__image" style:background-image={backgroundImage(NEWS_ARTWORK)}></div>
		<div class="hp-news-hero__content">
			<div class="hp-kicker">{t(':hotel Community', { hotel })}</div>
			<h1>{t('Tags')}</h1>
			<p>{t('Search for a tag to find users with the same interests.')}</p>
		</div>
	</section>

	{#if data.popular.length}
		<nav class="hp-news-chips hp-news-card-shell" aria-label={t('Popular tags')}>
			{#each data.popular.slice(0, 12) as tag (tag.tag)}
				<a href={tagHref(tag.tag)} class={['hp-news-chip', data.found?.tag === tag.tag && 'is-active']}>{tag.tag} <span>{tag.count}</span></a>
			{/each}
		</nav>
	{/if}

	<section class="hp-news-main-grid">
		<aside class="hp-sidebar">
			<div class="hp-panel hp-panel-pad">
				<h3>{t('Search tags')}</h3>
				<form class="hp-search" method="GET" action="/community/tags" role="search">
					<input type="text" name="tag" value={data.searched} maxlength="25" placeholder={t('Tag')} aria-label={t('Tag')} />
					<button type="submit" aria-label={t('Search')}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4.2-4.2"></path></svg>
					</button>
				</form>
			</div>

			{#if data.user}
				<div class="hp-panel hp-panel-pad">
					<h3>{t('My tags')}</h3>
					<div class="hp-list-sub">{t('You can have a maximum of :max tags.', { max: data.max })}</div>
					<div class="hp-tag-list">
						{#each data.mine as tag (tag)}
							<form method="POST" action="?/remove" use:enhance class="hp-tag-mine">
								<a href={tagHref(tag)}>{tag}</a>
								<input type="hidden" name="tag" value={tag} />
								<button type="submit" aria-label={`${t('Remove')} ${tag}`}>×</button>
							</form>
						{:else}
							<p class="hp-tag-note">{t('You have no tags yet. Add a tag that describes you!')}</p>
						{/each}
					</div>
					{#if data.mine.length < data.max}
						<form method="POST" action="?/add" use:enhance class="hp-search hp-tag-add">
							<input name="tag" required maxlength="25" pattern={'#?[A-Za-z0-9_-]{2,25}'} placeholder={t('Tag')} aria-label={t('Add a tag')} />
							<button type="submit" aria-label={t('Add a tag')}>+</button>
						</form>
					{/if}
					{#if form && form.action === 'tags' && 'error' in form}<p class="hp-tag-error" role="alert">{form.error}</p>{/if}
				</div>
			{/if}

			<div class="hp-panel hp-panel-pad">
				<h3>{t('Popular tags')}</h3>
				<div class="hp-tag-list">
					{#each data.popular as tag (tag.tag)}
						<a href={tagHref(tag.tag)} class={['hp-tag-chip', data.found?.tag === tag.tag && 'is-active']}>{tag.tag} <span>{tag.count}</span></a>
					{:else}
						<p class="hp-tag-note">{t('Nobody has added a tag yet.')}</p>
					{/each}
				</div>
			</div>
		</aside>

		<div class="hp-news-stack">
			{#if data.found}
				<div class="hp-panel hp-news-list">
					<h3>{t('Search tags')}</h3>
					{#if data.found.tag}
						<h2>#{data.found.tag}</h2>
						<div class="hp-list-sub">{t(':count results for ":search"', { count: data.found.total, search: data.found.tag })}</div>
						<div class="hp-tag-players">
							{#each data.found.users as user (user.username)}
								<a class="hp-tag-player" href={profileHref(user.username)}>
									<img src={head(user.look)} alt="" loading="lazy" />
									<span>
										<strong><i class={['hp-tag-dot', user.online && 'is-online']}></i>{user.username}</strong>
										<small>{user.motto}</small>
									</span>
								</a>
							{:else}
								<div class="hp-empty">{t('No results found.')}</div>
							{/each}
						</div>
						{#if data.found.pages > 1}
							<nav class="hp-news-pager" aria-label={t('Pages')}>
								{#if data.found.page <= 1}<span class="hp-news-pager__btn is-disabled" aria-disabled="true">←</span>{:else}<a class="hp-news-pager__btn" href={href(data.found.page - 1)} aria-label={t('Previous page')}>←</a>{/if}
								<span class="hp-news-pager__btn is-current">{data.found.page}</span>
								{#if data.found.page >= data.found.pages}<span class="hp-news-pager__btn is-disabled" aria-disabled="true">→</span>{:else}<a class="hp-news-pager__btn" href={href(data.found.page + 1)} aria-label={t('Next page')}>→</a>{/if}
								<span class="hp-news-pager__info">{t('Page :page of :pages', { page: data.found.page, pages: data.found.pages })}</span>
							</nav>
						{/if}
					{:else}
						<div class="hp-empty">{t('A tag may only contain letters, numbers, dashes and underscores.')}</div>
					{/if}
				</div>
			{/if}

			<div class="hp-panel hp-news-list">
				<h3>{t('Tag fight')}</h3>
				<h2>{t('Pick two tags and let them fight!')}</h2>
				<div class="hp-list-sub">{t('The tag more players carry wins.')}</div>
				<form
					method="POST"
					action="?/fight"
					class="hp-tag-fight"
					use:enhance={() => {
						stage = 'fighting';
						const started = Date.now();
						return async ({ update }) => {
							await update({ reset: false });
							// Let the fight run for a moment, as the old hotel page did.
							setTimeout(() => (stage = 'done'), Math.max(0, 1500 - (Date.now() - started)));
						};
					}}
				>
					<input class="hp-select" name="first" required maxlength="25" placeholder={t('First tag')} aria-label={t('First tag')} />
					<img src={`/assets/images/tagfight/${fightImage}.gif`} alt={stage === 'fighting' ? t('Fighting...') : ''} />
					<input class="hp-select" name="second" required maxlength="25" placeholder={t('Second tag')} aria-label={t('Second tag')} />
					<button type="submit" class="hp-news-feature__cta" disabled={stage === 'fighting'}>{stage === 'fighting' ? t('Fighting...') : t('Fight!')}</button>
				</form>
				{#if form && form.action === 'fight' && 'error' in form}<p class="hp-tag-error" role="alert">{form.error}</p>{/if}
				{#if fight && stage === 'done'}
					<div class="hp-tag-result" role="status">
						<div class={[fight.winner === 'first' && 'is-winner']}><strong>{fight.first.tag}</strong><small>{players(fight.first.count)}</small></div>
						<p>{fight.winner === 'draw' ? t("It's a draw!") : t(':tag wins the fight!', { tag: fight.winner === 'first' ? fight.first.tag : fight.second.tag })}</p>
						<div class={[fight.winner === 'second' && 'is-winner']}><strong>{fight.second.tag}</strong><small>{players(fight.second.count)}</small></div>
					</div>
				{/if}
			</div>
		</div>
	</section>
</div>

<style>
	.hp-tag-list {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.hp-tag-chip,
	.hp-tag-mine {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		height: 34px;
		padding: 0 12px;
		border-radius: 12px;
		border: 1px solid rgba(255, 255, 255, 0.075);
		background: rgba(255, 255, 255, 0.045);
		color: #edf5e8;
		text-decoration: none;
		font-size: 12px;
		font-weight: 950;
		transition: 0.18s ease;
	}

	.hp-tag-chip span {
		opacity: 0.55;
	}

	.hp-tag-chip:hover,
	.hp-tag-chip.is-active {
		border-color: rgba(var(--prime-accent-rgb), 0.28);
		background: rgba(var(--prime-accent-rgb), 0.12);
		color: var(--hp-prime);
	}

	.hp-tag-mine {
		padding-right: 5px;
		border-color: rgba(var(--prime-accent-rgb), 0.22);
		background: rgba(var(--prime-accent-rgb), 0.1);
	}

	.hp-tag-mine a {
		color: var(--hp-prime);
		text-decoration: none;
	}

	.hp-tag-mine button {
		width: 24px;
		height: 24px;
		border: 0;
		border-radius: 8px;
		background: rgba(255, 255, 255, 0.08);
		color: #f7fbf3;
		font-weight: 950;
		cursor: pointer;
	}

	.hp-tag-mine button:hover {
		background: rgba(255, 90, 90, 0.35);
	}

	.hp-tag-add {
		margin-top: 14px;
	}

	.hp-tag-add input {
		height: 48px;
	}

	.hp-tag-add button {
		width: 48px;
		height: 48px;
		font-size: 22px;
	}

	.hp-tag-note {
		margin: 0;
		color: rgba(247, 251, 243, 0.62);
		font-weight: 800;
		font-size: 13px;
	}

	.hp-tag-error {
		margin: 12px 0 0;
		color: #ff7b7b;
		font-size: 13px;
		font-weight: 800;
	}

	.hp-tag-players {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 12px;
	}

	.hp-tag-players .hp-empty {
		grid-column: 1 / -1;
	}

	.hp-tag-player {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 12px;
		border-radius: 16px;
		border: 1px solid rgba(255, 255, 255, 0.075);
		background: rgba(255, 255, 255, 0.035);
		color: #fff;
		text-decoration: none;
		transition: 0.2s ease;
	}

	.hp-tag-player:hover {
		transform: translateY(-2px);
		border-color: rgba(var(--prime-accent-rgb), 0.28);
	}

	.hp-tag-player img {
		width: 54px;
		height: 54px;
		flex: 0 0 54px;
		object-fit: none;
		/* The head sits low in a head-only picture: show it centred. */
		object-position: center -13px;
		border-radius: 14px;
		background: rgba(var(--prime-accent-rgb), 0.09);
		image-rendering: pixelated;
	}

	.hp-tag-player span {
		min-width: 0;
	}

	.hp-tag-player strong,
	.hp-tag-player small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hp-tag-player small {
		margin-top: 3px;
		color: rgba(247, 251, 243, 0.58);
		font-weight: 800;
	}

	.hp-tag-dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 6px;
		border-radius: 50%;
		background: #6b756c;
		vertical-align: middle;
	}

	.hp-tag-dot.is-online {
		background: var(--hp-prime);
		box-shadow: 0 0 10px rgba(var(--prime-accent-rgb), 0.8);
	}

	.hp-tag-fight {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto;
		gap: 14px;
		align-items: center;
	}

	/* The fight pictures have a white background: framed like a card so they sit well on the dark panel. */
	/* Twice the pictures' own size (160x120), so the pixels stay sharp. */
	.hp-tag-fight img {
		width: 240px;
		height: 180px;
		max-width: 100%;
		object-fit: contain;
		background: #fff;
		border-radius: 14px;
		border: 2px solid rgba(var(--prime-accent-rgb), 0.35);
		box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
		image-rendering: pixelated;
	}

	.hp-tag-fight button {
		margin: 0;
		border: 0;
		cursor: pointer;
	}

	.hp-tag-fight button:disabled {
		opacity: 0.55;
		cursor: wait;
	}

	.hp-tag-result {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		gap: 14px;
		align-items: center;
		margin-top: 18px;
		text-align: center;
	}

	.hp-tag-result div {
		padding: 14px;
		border-radius: 16px;
		border: 1px solid rgba(255, 255, 255, 0.075);
		background: rgba(255, 255, 255, 0.035);
	}

	.hp-tag-result div.is-winner {
		border-color: rgba(var(--prime-accent-rgb), 0.35);
		background: rgba(var(--prime-accent-rgb), 0.12);
	}

	.hp-tag-result strong,
	.hp-tag-result small {
		display: block;
	}

	.hp-tag-result small {
		margin-top: 4px;
		color: rgba(247, 251, 243, 0.62);
		font-weight: 800;
	}

	.hp-tag-result p {
		margin: 0;
		font-weight: 950;
		color: var(--hp-prime);
	}

	@media (max-width: 640px) {
		.hp-tag-fight {
			grid-template-columns: 1fr;
			justify-items: center;
		}

		.hp-tag-fight input,
		.hp-tag-fight button {
			width: 100%;
		}

		.hp-tag-result {
			grid-template-columns: 1fr;
		}
	}
</style>
