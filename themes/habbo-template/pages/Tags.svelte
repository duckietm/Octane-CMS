<script lang="ts">
	import { enhance } from '$app/forms';
	import CommunityTabs from '#theme/components/CommunityTabs.svelte';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import Pagination from '#theme/components/Pagination.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TagsData, TagsForm } from '#lib/theme.ts';

	/** Player tags in the hotel look: finding players by tag and the tag fight, with my tags and the popular tags beside them. */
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

<CommunityTabs />

<div class="col-span-12 flex min-w-0 flex-col gap-6 lg:col-span-8">
	<ContentCard icon="chat-icon" title={t()('Search tags')} subtitle={t()('Search for a tag to find users with the same interests.')}>
		<form method="GET" class="flex gap-2" role="search">
			<input name="tag" value={data.searched} maxlength="25" placeholder={t()('Tag')} aria-label={t()('Tag')} class="hb-input hb-field min-w-0 flex-1" />
			<button class="hb-btn hb-btn-blue hb-tags-btn">{t()('Search')}</button>
		</form>

		{#if data.found}
			{#if data.found.tag}
				<p class="hb-tags-meta">{t()(':count results for ":search"', { count: data.found.total, search: data.found.tag })}</p>
				<ul class="hb-tags-found">
					{#each data.found.users as user (user.username)}
						<li>
							<a href={home(user.username)} class="hb-tags-person">
								<img src={`${data.site.avatarImager}${user.look}&headonly=1&direction=2&head_direction=2`} alt="" loading="lazy" />
								<span class="min-w-0">
									<b>
										<i class={['hb-dot', user.online && 'hb-dot-on']} title={user.online ? t()('Online') : t()('Offline')}></i>
										<span class="sr-only">{user.online ? t()('Online') : t()('Offline')}:</span>
										<span class="truncate">{user.username}</span>
									</b>
									<small>{user.motto}</small>
								</span>
							</a>
						</li>
					{:else}
						<li class="hb-tags-meta">{t()('No results found.')}</li>
					{/each}
				</ul>
			{:else}
				<p class="hb-field-error" role="alert">{t()('A tag may only contain letters, numbers, dashes and underscores.')}</p>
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
			<input name="first" required maxlength="25" placeholder={t()('First tag')} aria-label={t()('First tag')} class="hb-input hb-field min-w-0" />
			<img src={`/assets/images/tagfight/${fightImage}.gif`} alt={stage === 'fighting' ? t()('Fighting...') : ''} class="h-20 shrink-0" />
			<input name="second" required maxlength="25" placeholder={t()('Second tag')} aria-label={t()('Second tag')} class="hb-input hb-field min-w-0" />
			<button disabled={stage === 'fighting'} class="hb-btn hb-btn-green hb-tags-btn w-full sm:w-auto">{stage === 'fighting' ? t()('Fighting...') : t()('Fight!')}</button>
		</form>
		{#if form && form.action === 'fight' && 'error' in form}<Notice error={form.error} />{/if}
		{#if fight && stage === 'done'}
			<div class="hb-tags-result" role="status">
				<div class={['hb-tags-side', fight.winner === 'first' && 'hb-tags-win']}><p class="font-bold">{fight.first.tag}</p><p class="hb-tags-meta">{plural(fight.first.count)}</p></div>
				<p class="hb-condensed hb-tags-verdict">{fight.winner === 'draw' ? t()("It's a draw!") : t()(':tag wins the fight!', { tag: fight.winner === 'first' ? fight.first.tag : fight.second.tag })}</p>
				<div class={['hb-tags-side', fight.winner === 'second' && 'hb-tags-win']}><p class="font-bold">{fight.second.tag}</p><p class="hb-tags-meta">{plural(fight.second.count)}</p></div>
			</div>
		{/if}
	</ContentCard>
</div>

<div class="col-span-12 flex min-w-0 flex-col gap-6 lg:col-span-4">
	{#if data.user}
		<ContentCard icon="friends-icon" title={t()('My tags')} subtitle={t()('You can have a maximum of :max tags.', { max: data.max })}>
			<div class="hb-tags-cloud">
				{#each data.mine as tag (tag)}
					<form method="POST" action="?/remove" {@attach enhance()} class="hb-tags-mine">
						<a href={`/community/tags?tag=${encodeURIComponent(tag)}`} class="hb-tag">{tag}</a>
						<input type="hidden" name="tag" value={tag} />
						<button class="hb-tags-remove" aria-label={`${t()('Remove')} ${tag}`}>&times;</button>
					</form>
				{:else}
					<p class="hb-tags-meta">{t()('You have no tags yet. Add a tag that describes you!')}</p>
				{/each}
			</div>
			{#if data.mine.length < data.max}
				<form method="POST" action="?/add" {@attach enhance()} class="flex gap-2">
					<input name="tag" required maxlength="25" pattern="#?[A-Za-z0-9_-]{'{'}2,25{'}'}" placeholder={t()('Tag')} aria-label={t()('Tag')} class="hb-input hb-field min-w-0 flex-1" />
					<button class="hb-btn hb-btn-green hb-tags-btn">+</button>
				</form>
			{/if}
			{#if form && form.action === 'tags' && 'error' in form}<Notice error={form.error} />{/if}
		</ContentCard>
	{/if}

	<ContentCard icon="chat-icon" title={t()('Popular tags')} subtitle={t()('Find new friends')}>
		<div class="hb-tags-cloud">
			{#each data.popular as tag (tag.tag)}
				<a href={`/community/tags?tag=${encodeURIComponent(tag.tag)}`} class="hb-tag" aria-current={data.found?.tag === tag.tag ? 'page' : undefined}>{tag.tag} <small>{tag.count}</small></a>
			{:else}
				<p class="hb-tags-meta">{t()('Nobody has added a tag yet.')}</p>
			{/each}
		</div>
	</ContentCard>
</div>

<style>
	.hb-tags-btn {
		flex: none;
		min-height: 40px;
		padding: 0 18px;
	}

	.hb-tags-meta {
		font-size: 14px;
		color: #9fc8ea;
	}

	.hb-tags-found {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 8px;
	}

	.hb-tags-found a.hb-tags-person {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px;
		border-radius: 3px;
		background: rgb(0 0 0 / 0.18);
		color: #fff;
	}

	.hb-tags-found a.hb-tags-person:hover {
		background: rgb(255 255 255 / 0.1);
	}

	.hb-tags-person img {
		flex: none;
		width: 40px;
		height: 40px;
		object-fit: none;
	}

	.hb-tags-person b {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}

	.hb-tags-person small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 13px;
		color: #9fc8ea;
	}

	.hb-tags-result {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 8px;
		text-align: center;
	}

	.hb-tags-side {
		min-width: 0;
		padding: 8px;
		border-radius: 3px;
		background: rgb(0 0 0 / 0.18);
		overflow-wrap: anywhere;
	}

	.hb-tags-win {
		background: var(--hb-green);
		box-shadow: inset 0 0 0 2px #5fd36c;
	}

	.hb-tags-win .hb-tags-meta {
		color: #e6f1fb;
	}

	.hb-tags-verdict {
		max-width: 12em;
		font-size: 20px;
		text-transform: uppercase;
		color: #fff;
	}

	@media (max-width: 479px) {
		.hb-tags-result {
			grid-template-columns: 1fr 1fr;
		}

		.hb-tags-verdict {
			grid-column: 1 / -1;
			order: 3;
			max-width: none;
		}
	}

	.hb-tags-cloud {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.hb-tags-cloud a.hb-tag {
		padding: 3px 10px;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.2);
		font-size: 14px;
		color: #fff;
	}

	.hb-tags-cloud a.hb-tag:hover,
	.hb-tags-cloud a.hb-tag[aria-current='page'] {
		background: var(--hb-blue-hover);
		text-decoration: none;
	}

	.hb-tag small {
		opacity: 0.6;
	}

	.hb-tags-mine {
		display: flex;
		align-items: center;
		gap: 2px;
		border-radius: 999px;
		background: var(--hb-blue);
	}

	.hb-tags-cloud .hb-tags-mine a.hb-tag {
		background: transparent;
		padding-right: 4px;
	}

	.hb-tags-cloud .hb-tags-mine a.hb-tag:hover {
		background: transparent;
		text-decoration: underline;
	}

	.hb-tags-remove {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		margin-right: 4px;
		border-radius: 50%;
		background: rgb(255 255 255 / 0.25);
		line-height: 1;
		color: #fff;
		cursor: pointer;
	}

	.hb-tags-remove:hover {
		background: rgb(255 255 255 / 0.45);
	}
</style>
