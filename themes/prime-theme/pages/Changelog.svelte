<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import { changeType, releaseStatus } from '#lib/changelog.ts';
	import type { ChangelogData } from '#lib/theme.ts';
	import { formatDate, formatNumber } from '../components/prime';

	/**
	 * The Prime release center (changelog/index.blade.php): the hero with the counts and the current version, search
	 * and the area and change type filters, then the releases with their changes, ten a page. The releases are kept
	 * in the housekeeping (Community → Changelog).
	 */
	let { data }: { data: ChangelogData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const number = (value: number) => formatNumber(data.locale, value);
	const day = (iso: string) => formatDate(data.locale, `${iso}T12:00:00`);

	/** A link to this page with the filters changed (null removes one); a new filter starts on page 1. */
	const link = (change: { q?: string | null; category?: string | null; type?: string | null; page?: number | null }) => {
		const values = { q: data.search || null, category: data.area, type: data.type, page: null as number | null, ...change };
		const params = new URLSearchParams();
		for (const [key, value] of Object.entries(values)) if (value !== null && value !== undefined && value !== '') params.set(key, String(value));
		const query = params.toString();
		return `/changelog${query ? `?${query}` : ''}`;
	};
	const anchor = (version: string) => version.replace(/[^A-Za-z0-9]/g, '');
	const filtered = $derived(!!(data.search || data.area || data.type));
</script>

<svelte:head><title>{t('Changelog')} - {hotel}</title></svelte:head>

<section class="hp-changelog-page hp-prime-page">
	<div class="hp-changelog-bg"></div>

	<div class="hp-container hp-changelog-hero">
		<div class="hp-changelog-hero__copy">
			<span class="hp-changelog-kicker"><i></i> {t(':hotel Release Center', { hotel })}</span>
			<h1>{t("What's new?")}</h1>
			<p>{t('Here you find the finished :hotel releases. Internal test versions and small development steps are combined, so the overview stays clear.', { hotel })}</p>

			<div class="hp-changelog-hero__facts" aria-label={t('Changelog overview')}>
				<span><strong>{number(data.overview.releases)}</strong> {t('Releases')}</span>
				<span><strong>{number(data.overview.areas.length)}</strong> {t('Areas')}</span>
				<span><strong>{number(data.overview.changes)}</strong> {t('Changes')}</span>
			</div>
		</div>

		<aside class="hp-changelog-current">
			<span>{t('Current public version')}</span>
			{#if data.current}
				{@const status = releaseStatus(data.current.status, t)}
				<strong>{data.current.version}</strong>
				<em>{data.current.title}</em>
				{#if data.current.summary}<p>{data.current.summary}</p>{/if}
				<div class="hp-changelog-current__meta">
					<small>{day(data.current.releasedOn)}</small>
					<b class={['hp-release-status', status.class]}>{status.label}</b>
				</div>
			{:else}
				<strong>—</strong>
				<p>{t('The first release appears here as soon as it is published.')}</p>
			{/if}
		</aside>
	</div>

	<div class="hp-container hp-changelog-layout">
		<aside class="hp-changelog-sidebar">
			<form class="hp-changelog-search" method="GET" action="/changelog">
				<label for="changelog-search">{t('Search the changelog')}</label>
				<div>
					<input id="changelog-search" type="search" name="q" value={data.search} maxlength="100" placeholder={t('Version or feature ...')} />
					<button type="submit">{t('Search')}</button>
				</div>
				{#if data.area}<input type="hidden" name="category" value={data.area} />{/if}
				{#if data.type}<input type="hidden" name="type" value={data.type} />{/if}
				{#if filtered}<a class="hp-changelog-reset" href="/changelog">{t('Clear all filters')}</a>{/if}
			</form>

			{#if data.overview.areas.length}
				<div class="hp-changelog-filter-card">
					<span>{t('Areas')}</span>
					<a class={[!data.area && 'is-active']} href={link({ category: null })}>{t('All')}</a>
					{#each data.overview.areas as area (area.slug)}
						<a class={[data.area === area.slug && 'is-active']} href={link({ category: area.slug })}>
							{area.name}
							<small>{number(area.count)}</small>
						</a>
					{/each}
				</div>
			{/if}

			{#if data.overview.types.length}
				<div class="hp-changelog-filter-card">
					<span>{t('Kinds of change')}</span>
					<a class={[!data.type && 'is-active']} href={link({ type: null })}>{t('All')}</a>
					{#each data.overview.types as kind (kind.type)}
						{@const meta = changeType(kind.type, t)}
						<a class={[data.type === kind.type && 'is-active']} href={link({ type: kind.type })}>
							<span class="hp-changelog-filter-name"><i>{meta.icon}</i>{meta.label}</span>
							<small>{number(kind.count)}</small>
						</a>
					{/each}
				</div>
			{/if}
		</aside>

		<div class="hp-changelog-feed">
			{#each data.releases as release (release.id)}
				{@const status = releaseStatus(release.status, t)}
				<article class={['hp-release-card', release.id === data.current?.id && 'is-current']} id={anchor(release.version)}>
					<header class="hp-release-card__head">
						<div>
							<span>{release.area}</span>
							<h2>{release.version} <small>— {release.title}</small></h2>
							{#if release.summary}<p>{release.summary}</p>{/if}
						</div>
						<div class="hp-release-card__meta">
							{#if release.id === data.current?.id}<b class="hp-current-pill">{t('Current version')}</b>{/if}
							<b class={['hp-release-status', status.class]}>{status.label}</b>
							<time datetime={release.releasedOn}>{day(release.releasedOn)}</time>
						</div>
					</header>

					{#if release.entries.length}
						<div class="hp-release-entries">
							{#each release.entries as entry, index (index)}
								{@const meta = changeType(entry.type, t)}
								<div class={['hp-release-entry', meta.class]}>
									<div class="hp-release-entry__badge" aria-hidden="true">{meta.icon}</div>
									<div>
										<span>{meta.label}</span>
										<strong>{entry.title}</strong>
										{#if entry.body}<p>{entry.body}</p>{/if}
									</div>
								</div>
							{/each}
						</div>
					{/if}
				</article>
			{:else}
				<div class="hp-changelog-empty">
					<strong>{filtered ? t('No releases match your search.') : t('No releases yet.')}</strong>
					{#if filtered}<a href="/changelog">{t('Clear all filters')}</a>{/if}
				</div>
			{/each}

			{#if data.pages > 1}
				<nav class="hp-changelog-pagination" aria-label={t('Changelog pages')}>
					{#if data.page <= 1}<span aria-disabled="true">← {t('Newer')}</span>{:else}<a href={link({ page: data.page - 1 })}>← {t('Newer')}</a>{/if}
					<strong>{t('Page :page of :pages', { page: data.page, pages: data.pages })}</strong>
					{#if data.page >= data.pages}<span aria-disabled="true">{t('Older')} →</span>{:else}<a href={link({ page: data.page + 1 })}>{t('Older')} →</a>{/if}
				</nav>
			{/if}
		</div>
	</div>
</section>

<style>
	/* The search field may shrink: otherwise its own width pushes the sidebar under the releases. */
	.hp-changelog-sidebar,
	.hp-changelog-sidebar > * {
		min-width: 0;
	}

	.hp-changelog-search input {
		min-width: 0;
		width: 100%;
	}

	/* Not in the Prime stylesheet: the "clear filters" link and the empty list. */
	.hp-changelog-reset {
		display: inline-block;
		margin-top: 10px;
		color: var(--prime-accent-hover, #9be15d);
		font-size: 12px;
		font-weight: 850;
		text-decoration: none;
	}

	.hp-changelog-empty {
		display: grid;
		gap: 10px;
		justify-items: start;
		padding: 28px;
		border: 1px dashed rgba(255, 255, 255, 0.12);
		border-radius: 20px;
		color: #dfe8dd;
	}

	.hp-changelog-empty a {
		color: var(--prime-accent-hover, #9be15d);
		font-weight: 850;
	}
</style>
