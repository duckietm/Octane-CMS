<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { changeType, releaseStatus } from '#lib/changelog.ts';
	import type { ChangelogData } from '#lib/theme.ts';

	/** The changelog (housekeeping: Community → Changelog): search, area and type filters, the releases ten a page. */
	let { data }: { data: ChangelogData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	const link = (change: { q?: string | null; category?: string | null; type?: string | null; page?: number | null }) => {
		const values = { q: data.search || null, category: data.area, type: data.type, page: null as number | null, ...change };
		const params = new URLSearchParams();
		for (const [key, value] of Object.entries(values)) if (value !== null && value !== undefined && value !== '') params.set(key, String(value));
		const query = params.toString();
		return `/changelog${query ? `?${query}` : ''}`;
	};
	// The text takes the card's colour (white cards in Atom-Theme, dark ones in other themes): only shades of it here.
	const chip = (active: boolean) => ['rounded-full border px-3 py-1 text-sm', active ? 'border-[var(--atom-accent,#eeb425)] bg-[var(--atom-accent,#eeb425)] font-semibold !text-gray-900' : 'border-current/25 !text-inherit hover:border-[var(--atom-accent,#eeb425)]'];
</script>

<svelte:head><title>{t('Changelog')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex min-w-0 flex-col gap-4 [overflow-wrap:anywhere] lg:col-span-4">
	<ContentCard icon="chat-icon" title={t('Changelog')} subtitle={t('Releases') + ': ' + data.overview.releases + ' · ' + t('Changes') + ': ' + data.overview.changes}>
		<form method="GET" action="/changelog" class="flex gap-2" role="search">
			<input type="search" name="q" value={data.search} maxlength="100" placeholder={t('Version or feature ...')} aria-label={t('Search the changelog')} class="w-full min-w-0 rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" />
			<button class="shrink-0 rounded bg-[var(--atom-accent,#eeb425)] px-4 font-semibold text-white [overflow-wrap:normal]">{t('Search')}</button>
		</form>
		{#if data.overview.areas.length}
			<p class="text-sm font-semibold">{t('Areas')}</p>
			<div class="flex flex-wrap gap-2">
				<a href={link({ category: null })} class={chip(!data.area)}>{t('All')}</a>
				{#each data.overview.areas as area (area.slug)}<a href={link({ category: area.slug })} class={chip(data.area === area.slug)}>{area.name} ({area.count})</a>{/each}
			</div>
		{/if}
		{#if data.overview.types.length}
			<p class="text-sm font-semibold">{t('Kinds of change')}</p>
			<div class="flex flex-wrap gap-2">
				<a href={link({ type: null })} class={chip(!data.type)}>{t('All')}</a>
				{#each data.overview.types as kind (kind.type)}<a href={link({ type: kind.type })} class={chip(data.type === kind.type)}>{changeType(kind.type, t).icon} {changeType(kind.type, t).label} ({kind.count})</a>{/each}
			</div>
		{/if}
	</ContentCard>
</div>

<div class="col-span-12 flex min-w-0 flex-col gap-4 [overflow-wrap:anywhere] lg:col-span-8">
	{#each data.releases as release (release.id)}
		<ContentCard icon="chat-icon" title={`${release.version} — ${release.title}`} subtitle={`${release.area} · ${releaseStatus(release.status, t).label} · ${release.releasedOn}`}>
			{#if release.summary}<p class="text-sm opacity-90">{release.summary}</p>{/if}
			<ul class="flex flex-col gap-2">
				{#each release.entries as entry, index (index)}
					{const meta = $derived(changeType(entry.type, t))}
					<li class="flex gap-2 rounded border border-current/20 p-2">
						<span class="font-bold text-[var(--atom-accent,#eeb425)]" aria-hidden="true">{meta.icon}</span>
						<span class="min-w-0"><span class="text-xs font-semibold uppercase opacity-70">{meta.label}</span><strong class="block">{entry.title}</strong>{#if entry.body}<span class="block text-sm opacity-85">{entry.body}</span>{/if}</span>
					</li>
				{/each}
			</ul>
		</ContentCard>
	{:else}
		<ContentCard icon="chat-icon" title={t('Changelog')}><p>{t('No releases yet.')}</p></ContentCard>
	{/each}
	{#if data.pages > 1}
		<nav class="flex items-center justify-between" aria-label={t('Changelog pages')}>
			{#if data.page > 1}<a href={link({ page: data.page - 1 })} class="font-semibold">← {t('Newer')}</a>{:else}<span></span>{/if}
			<span class="text-sm opacity-70">{t('Page :page of :pages', { page: data.page, pages: data.pages })}</span>
			{#if data.page < data.pages}<a href={link({ page: data.page + 1 })} class="font-semibold">{t('Older')} →</a>{:else}<span></span>{/if}
		</nav>
	{/if}
</div>
