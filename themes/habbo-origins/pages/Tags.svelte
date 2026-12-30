<script lang="ts">
	import { enhance } from '$app/forms';
	import Pagination from '../components/Pagination.svelte';
	import Panel from '../components/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TagsData, TagsForm } from '#lib/theme.ts';

	/** habbo-origins' tags: finding players by tag and the tag fight on the left, my tags and popular tags on the right. */
	let { data, form }: { data: TagsData; form: TagsForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const home = (username: string) => `/home/${encodeURIComponent(username)}`;

	// The fight plays its animation (start, fight, result) before showing who won.
	let stage = $state<'idle' | 'fighting' | 'done'>('idle');
	const fight = $derived(form && 'fight' in form ? form.fight : null);
	const fightImage = $derived(stage === 'fighting' ? 'fight' : stage === 'done' && fight ? (fight.winner === 'first' ? 'first-wins' : fight.winner === 'second' ? 'second-wins' : 'start') : 'start');
	const plural = (count: number) => (count === 1 ? t(':count user|:count users').split('|')[0] : (t(':count user|:count users').split('|')[1] ?? ':count users')).replace(':count', String(count));
</script>

<svelte:head><title>{t('Tags')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<h1 class="ho-title ho-title-big">{t('Tags')}</h1>
		<p class="ho-lead">{t('Search for a tag to find users with the same interests.')}</p>
		<form method="GET" class="ho-rare-search" role="search">
			<input name="tag" class="ho-field" value={data.searched} maxlength="25" placeholder={t('Tag')} aria-label={t('Tag')} />
			<button class="ho-button">{t('Search')}</button>
		</form>

		{#if data.found}
			{#if data.found.tag}
				<p class="ho-lead">{t(':count results for ":search"', { count: data.found.total, search: data.found.tag })}</p>
				{#if data.found.users.length === 0}
					<p class="ho-shop-empty">{t('No results found.')}</p>
				{:else}
					<ul class="ho-people">
						{#each data.found.users as user (user.username)}
							<li>
								<a href={home(user.username)}>
									<span class="ho-rare-head"><img src={`${data.site.avatarImager}${user.look}&headonly=1&size=s&direction=2&head_direction=3`} alt="" loading="lazy" /></span>
									<span class="ho-people-text"><b><span class={['ho-online', user.online && 'ho-online-on']}></span>{user.username}</b><small>{user.motto}</small></span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
				<Pagination page={data.found.page} pages={data.found.pages} />
			{:else}
				<p class="ho-notice ho-notice-error" role="alert">{t('A tag may only contain letters, numbers, dashes and underscores.')}</p>
			{/if}
		{/if}

		<Panel title={t('Tag fight')} subtitle={t('Pick two tags and let them fight!')}>
			<form
				method="POST"
				action="?/fight"
				class="ho-fight"
				{@attach enhance(() => {
					stage = 'fighting';
					const started = Date.now();
					return async ({ update }) => {
						await update({ reset: false });
						// Let the fight run for a moment, as the old hotel page did.
						setTimeout(() => (stage = 'done'), Math.max(0, 1500 - (Date.now() - started)));
					};
				})}
			>
				<input name="first" class="ho-field" required maxlength="25" placeholder={t('First tag')} aria-label={t('First tag')} />
				<img src={`/assets/images/tagfight/${fightImage}.gif`} alt={stage === 'fighting' ? t('Fighting...') : ''} />
				<input name="second" class="ho-field" required maxlength="25" placeholder={t('Second tag')} aria-label={t('Second tag')} />
				<button class="ho-button ho-button-red" disabled={stage === 'fighting'}>{stage === 'fighting' ? t('Fighting...') : t('Fight!')}</button>
			</form>
			{#if form && form.action === 'fight' && 'error' in form}<p class="ho-notice ho-notice-error" role="alert">{form.error}</p>{/if}
			{#if fight && stage === 'done'}
				<div class="ho-fight-result" role="status">
					<p class={fight.winner === 'first' ? 'ho-fight-won' : undefined}><b>{fight.first.tag}</b><small>{plural(fight.first.count)}</small></p>
					<strong>{fight.winner === 'draw' ? t("It's a draw!") : t(':tag wins the fight!', { tag: fight.winner === 'first' ? fight.first.tag : fight.second.tag })}</strong>
					<p class={fight.winner === 'second' ? 'ho-fight-won' : undefined}><b>{fight.second.tag}</b><small>{plural(fight.second.count)}</small></p>
				</div>
			{/if}
		</Panel>
	</div>

	<aside class="ho-split-side">
		{#if data.user}
			<Panel title={t('My tags')} subtitle={t('You can have a maximum of :max tags.', { max: data.max })} tone="steel">
				<div class="ho-tags">
					{#each data.mine as tag (tag)}
						<form method="POST" action="?/remove" {@attach enhance()} class="ho-tag ho-tag-mine">
							<a href={`/community/tags?tag=${encodeURIComponent(tag)}`}>{tag}</a>
							<input type="hidden" name="tag" value={tag} />
							<button aria-label={`${t('Remove')} ${tag}`}>&times;</button>
						</form>
					{:else}
						<p>{t('You have no tags yet. Add a tag that describes you!')}</p>
					{/each}
				</div>
				{#if data.mine.length < data.max}
					<form method="POST" action="?/add" {@attach enhance()} class="ho-tag-add">
						<input name="tag" class="ho-input" required maxlength="25" pattern="#?[A-Za-z0-9_-]{'{'}2,25{'}'}" placeholder={t('Tag')} aria-label={t('Tag')} />
						<button class="ho-button ho-button-green" aria-label={t('Add')}>+</button>
					</form>
				{/if}
				{#if form && form.action === 'tags' && 'error' in form}<p class="ho-signin-error" role="alert">{form.error}</p>{/if}
			</Panel>
		{/if}

		<Panel title={t('Popular tags')} subtitle={t('Find new friends')}>
			<div class="ho-tags">
				{#each data.popular as tag (tag.tag)}
					<a href={`/community/tags?tag=${encodeURIComponent(tag.tag)}`} class={['ho-tag', data.found?.tag === tag.tag && 'ho-tag-on']}>{tag.tag} <small>{tag.count}</small></a>
				{:else}
					<p class="ho-muted">{t('Nobody has added a tag yet.')}</p>
				{/each}
			</div>
		</Panel>
	</aside>
</div>
