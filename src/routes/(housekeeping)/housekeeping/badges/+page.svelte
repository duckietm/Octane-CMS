<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** Drawn badges waiting for staff: publish (gives the badge), edit the texts, unpublish or delete. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
</script>

<PageHead title={t()('Badges')} subtitle={t()('Drawn badges wait here for staff; publishing gives the badge to the player who drew it.')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Badges')}>
			<a href="/housekeeping/badges" class="hk-tab" aria-current="page">{t()('Drawn badges')}</a>
			<a href="/housekeeping/badges/hotel" class="hk-tab">{t()('Hotel badges')}</a>
		</nav>
		<nav class="hk-tabs" aria-label={t()('Status')}>
			{#each ['pending', 'published', 'all'] as show (show)}
				<a href={`?show=${show}`} class="hk-tab" aria-current={data.filter === show ? 'page' : undefined}>{t()(show)}</a>
			{/each}
		</nav>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#each data.rows as badge (badge.id)}
	<form method="POST" action="?/update" {@attach enhance()}>
		<input type="hidden" name="id" value={badge.id} />
		<Panel title={badge.username ?? `#${badge.user_id}`} subtitle={`${badge.code} · ${badge.created_at ? formatDateTime(new Date(badge.created_at), data.locale) : ''}`}>
			{#snippet actions()}<span class={['hk-badge', badge.published ? 'hk-badge-green' : 'hk-badge-amber']}>{badge.published ? t()('Published') : t()('Waiting for staff')}</span>{/snippet}
			<div class="flex flex-col gap-5 sm:flex-row">
				<img src={badge.badge_url} alt="" class="badge-checkerboard h-24 w-24 shrink-0 rounded-lg [image-rendering:pixelated]" />
				<div class="hk-form-grid flex-1">
					<label class="hk-field"><span class="hk-label">{t()('Badge Name')}</span><input name="name" value={badge.badge_name} maxlength="24" required class="hk-input" /></label>
					<label class="hk-field"><span class="hk-label">{t()('Badge description')}</span><input name="description" value={badge.badge_desc} maxlength="255" required class="hk-input" /></label>
				</div>
			</div>
			{#snippet footer()}
				<button formaction="?/delete" formnovalidate class="hk-btn hk-btn-ghost hk-danger-text mr-auto" onclick={(event) => !confirm(t()('Delete this badge? Its owner loses it.')) && event.preventDefault()}>{t()('Delete')}</button>
				<button class="hk-btn">{t()('Save')}</button>
				{#if badge.published}
					<button formaction="?/unpublish" class="hk-btn">{t()('Unpublish')}</button>
				{:else}
					<button formaction="?/publish" class="hk-btn hk-btn-success">{t()('Publish')}</button>
				{/if}
			{/snippet}
		</Panel>
	</form>
{:else}
	<div class="hk-card"><Empty text={t()('No badges here.')} /></div>
{/each}

{#if data.pages > 1}
	<div class="hk-pager hk-card">
		{#if data.page > 1}<a href={`?show=${data.filter}&page=${data.page - 1}`} class="hk-btn hk-btn-sm">&larr; {t()('Previous')}</a>{:else}<span></span>{/if}
		<span>{data.page} / {data.pages}</span>
		{#if data.page < data.pages}<a href={`?show=${data.filter}&page=${data.page + 1}`} class="hk-btn hk-btn-sm">{t()('Next')} &rarr;</a>{:else}<span></span>{/if}
	</div>
{/if}
