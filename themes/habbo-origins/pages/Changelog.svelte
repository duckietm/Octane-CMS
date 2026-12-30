<script lang="ts">
	import Panel from '../components/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { changeType, releaseStatus } from '#lib/changelog.ts';
	import type { ChangelogData } from '#lib/theme.ts';

	/** habbo-origins' changelog, the releases as Origins boxes. As Atom-Theme's: the changelog (housekeeping: Community → Changelog): search, area and type filters, the releases ten a page. */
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
</script>

<svelte:head><title>{t('Changelog')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split ho-split-left">
	<aside class="ho-split-side">
		<Panel title={t('Changelog')} subtitle={t('Releases') + ': ' + data.overview.releases + ' · ' + t('Changes') + ': ' + data.overview.changes} tone="steel">
			<form method="GET" action="/changelog" class="ho-tag-add" role="search">
				<input type="search" name="q" class="ho-input" value={data.search} maxlength="100" placeholder={t('Version or feature ...')} aria-label={t('Search the changelog')} />
				<button class="ho-button" aria-label={t('Search')}>🔍</button>
			</form>
			{#if data.overview.areas.length}
				<p class="ho-filter-title">{t('Areas')}</p>
				<div class="ho-tags">
					<a href={link({ category: null })} class={['ho-tag', !data.area && 'ho-tag-on']}>{t('All')}</a>
					{#each data.overview.areas as area (area.slug)}<a href={link({ category: area.slug })} class={['ho-tag', data.area === area.slug && 'ho-tag-on']}>{area.name} <small>{area.count}</small></a>{/each}
				</div>
			{/if}
			{#if data.overview.types.length}
				<p class="ho-filter-title">{t('Kinds of change')}</p>
				<div class="ho-tags">
					<a href={link({ type: null })} class={['ho-tag', !data.type && 'ho-tag-on']}>{t('All')}</a>
					{#each data.overview.types as kind (kind.type)}<a href={link({ type: kind.type })} class={['ho-tag', data.type === kind.type && 'ho-tag-on']}>{changeType(kind.type, t).icon} {changeType(kind.type, t).label} <small>{kind.count}</small></a>{/each}
				</div>
			{/if}
		</Panel>
	</aside>

	<div class="ho-split-main">
		<h1 class="ho-title ho-title-big">{t('Changelog')}</h1>
		{#each data.releases as release (release.id)}
			<Panel title={`${release.version} — ${release.title}`} subtitle={`${release.area} · ${releaseStatus(release.status, t).label} · ${release.releasedOn}`}>
				{#if release.summary}<p class="ho-release-summary">{release.summary}</p>{/if}
				<ul class="ho-changes">
					{#each release.entries as entry, index (index)}
						{const meta = $derived(changeType(entry.type, t))}
						<li>
							<span class="ho-change-icon" aria-hidden="true">{meta.icon}</span>
							<span><small>{meta.label}</small><b>{entry.title}</b>{#if entry.body}<span>{entry.body}</span>{/if}</span>
						</li>
					{/each}
				</ul>
			</Panel>
		{:else}
			<p class="ho-shop-empty">{t('No releases yet.')}</p>
		{/each}
		{#if data.pages > 1}
			<nav class="ho-pager" aria-label={t('Changelog pages')}>
				{#if data.page > 1}<a href={link({ page: data.page - 1 })} class="ho-button" rel="prev">« {t('Newer')}</a>{/if}
				<span>{t('Page :page of :pages', { page: data.page, pages: data.pages })}</span>
				{#if data.page < data.pages}<a href={link({ page: data.page + 1 })} class="ho-button" rel="next">{t('Older')} »</a>{/if}
			</nav>
		{/if}
	</div>
</div>
