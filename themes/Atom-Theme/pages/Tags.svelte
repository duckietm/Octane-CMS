<script lang="ts">
	import { enhance } from '$app/forms';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import Pagination from '#theme/components/Pagination.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TagsData, TagsForm } from '#lib/theme.ts';

	/** Player tags: my tags, popular tags, finding players by tag and the tag fight. */
	let { data, form }: { data: TagsData; form: TagsForm } = $props();
	const t = useTranslator();
	const home = (username: string) => `/home/${encodeURIComponent(username)}`;

	// The fight plays its animation (start, fight, result) before showing who won.
	let stage = $state<'idle' | 'fighting' | 'done'>('idle');
	const fight = $derived(form && 'fight' in form ? form.fight : null);
	const fightImage = $derived(stage === 'fighting' ? 'fight' : stage === 'done' && fight ? (fight.winner === 'first' ? 'first-wins' : fight.winner === 'second' ? 'second-wins' : 'start') : 'start');
	const plural = (count: number) => (count === 1 ? t()(':count user|:count users').split('|')[0] : (t()(':count user|:count users').split('|')[1] ?? ':count users')).replace(':count', String(count));
</script>

<svelte:head><title>{t()('Tags')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4 lg:col-span-8">
	<ContentCard icon="chat-icon" title={t()('Search tags')} subtitle={t()('Search for a tag to find users with the same interests.')}>
		<form method="GET" class="flex gap-2" role="search">
			<input name="tag" value={data.searched} maxlength="25" placeholder={t()('Tag')} aria-label={t()('Tag')} class="w-full rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" />
			<button class="rounded bg-[var(--atom-accent,#eeb425)] px-4 font-semibold text-white">{t()('Search')}</button>
		</form>

		{#if data.found}
			{#if data.found.tag}
				<p class="text-sm text-gray-500">{t()(':count results for ":search"', { count: data.found.total, search: data.found.tag })}</p>
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
					{#each data.found.users as user (user.username)}
						<a href={home(user.username)} class="flex items-center gap-2 rounded border border-gray-200 p-2 hover:border-[var(--atom-accent,#eeb425)] dark:border-gray-700">
							<img src={`${data.site.avatarImager}${user.look}&headonly=1&direction=2&head_direction=2`} alt="" class="h-10 w-10 object-none" loading="lazy" />
							<span class="min-w-0">
								<span class="flex items-center gap-1 font-semibold dark:text-gray-200"><span class={['h-2 w-2 rounded-full', user.online ? 'bg-green-500' : 'bg-gray-400']}></span>{user.username}</span>
								<span class="block truncate text-xs text-gray-500">{user.motto}</span>
							</span>
						</a>
					{:else}
						<p class="text-sm text-gray-500">{t()('No results found.')}</p>
					{/each}
				</div>
			{:else}
				<p class="text-sm text-red-500">{t()('A tag may only contain letters, numbers, dashes and underscores.')}</p>
			{/if}
		{/if}
	</ContentCard>
	{#if data.found?.tag}<Pagination page={data.found.page} pages={data.found.pages} />{/if}

	<ContentCard icon="duo-chat-icon" title={t()('Tag fight')} subtitle={t()('Pick two tags and let them fight!')}>
		<form
			method="POST"
			action="?/fight"
			{@attach enhance(() => {
				stage = 'fighting';
				const started = Date.now();
				return async ({ update }) => {
					await update({ reset: false });
					// Let the fight run for a moment, as the old hotel page did.
					setTimeout(() => (stage = 'done'), Math.max(0, 1500 - (Date.now() - started)));
				};
			})}
			class="flex flex-col items-center gap-3 sm:flex-row"
		>
			<input name="first" required maxlength="25" placeholder={t()('First tag')} aria-label={t()('First tag')} class="w-full rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" />
			<img src={`/assets/images/tagfight/${fightImage}.gif`} alt={stage === 'fighting' ? t()('Fighting...') : ''} class="h-20 shrink-0" />
			<input name="second" required maxlength="25" placeholder={t()('Second tag')} aria-label={t()('Second tag')} class="w-full rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" />
			<button disabled={stage === 'fighting'} class="shrink-0 rounded bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50">{stage === 'fighting' ? t()('Fighting...') : t()('Fight!')}</button>
		</form>
		{#if form && form.action === 'fight' && 'error' in form}<Notice error={form.error} />{/if}
		{#if fight && stage === 'done'}
			<div class="grid grid-cols-3 items-center gap-2 text-center dark:text-gray-200" role="status">
				<div class={['rounded p-2', fight.winner === 'first' && 'bg-green-100 dark:bg-green-900/40']}><p class="font-semibold">{fight.first.tag}</p><p class="text-sm text-gray-500">{plural(fight.first.count)}</p></div>
				<p class="font-bold">{fight.winner === 'draw' ? t()("It's a draw!") : t()(':tag wins the fight!', { tag: fight.winner === 'first' ? fight.first.tag : fight.second.tag })}</p>
				<div class={['rounded p-2', fight.winner === 'second' && 'bg-green-100 dark:bg-green-900/40']}><p class="font-semibold">{fight.second.tag}</p><p class="text-sm text-gray-500">{plural(fight.second.count)}</p></div>
			</div>
		{/if}
	</ContentCard>
</div>

<div class="col-span-12 flex flex-col gap-4 lg:col-span-4">
	{#if data.user}
		<ContentCard icon="friends-icon" title={t()('My tags')} subtitle={t()('You can have a maximum of :max tags.', { max: data.max })}>
			<div class="flex flex-wrap gap-2">
				{#each data.mine as tag (tag)}
					<form method="POST" action="?/remove" {@attach enhance()} class="flex max-w-full items-center gap-1 rounded-full bg-[var(--atom-accent,#eeb425)] py-1 pr-1 pl-3 text-sm text-white [overflow-wrap:anywhere]">
						<a href={`/community/tags?tag=${encodeURIComponent(tag)}`} class="min-w-0 hover:underline">{tag}</a>
						<input type="hidden" name="tag" value={tag} />
						<button class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/30 leading-none hover:bg-white/50" aria-label={`${t()('Remove')} ${tag}`}>&times;</button>
					</form>
				{:else}
					<p class="text-sm text-gray-500">{t()('You have no tags yet. Add a tag that describes you!')}</p>
				{/each}
			</div>
			{#if data.mine.length < data.max}
				<form method="POST" action="?/add" {@attach enhance()} class="flex gap-2">
					<input name="tag" required maxlength="25" pattern="#?[A-Za-z0-9_-]{'{'}2,25{'}'}" placeholder={t()('Tag')} aria-label={t()('Tag')} class="w-full rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" />
					<button class="rounded bg-green-600 px-4 font-semibold text-white hover:bg-green-700">+</button>
				</form>
			{/if}
			{#if form && form.action === 'tags' && 'error' in form}<Notice error={form.error} />{/if}
		</ContentCard>
	{/if}

	<ContentCard icon="chat-icon" title={t()('Popular tags')} subtitle={t()('Find new friends')}>
		<div class="flex flex-wrap gap-2">
			{#each data.popular as tag (tag.tag)}
				<a href={`/community/tags?tag=${encodeURIComponent(tag.tag)}`} class={['max-w-full rounded-full px-3 py-1 text-sm [overflow-wrap:anywhere] hover:bg-[var(--atom-accent,#eeb425)] hover:text-white', data.found?.tag === tag.tag ? 'bg-[var(--atom-accent,#eeb425)] text-white' : 'bg-gray-100 dark:bg-gray-700 dark:text-gray-200']}>{tag.tag} <span class="text-xs opacity-60">{tag.count}</span></a>
			{:else}
				<p class="text-sm text-gray-500">{t()('Nobody has added a tag yet.')}</p>
			{/each}
		</div>
	</ContentCard>
</div>
