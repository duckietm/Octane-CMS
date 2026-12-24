<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
</script>

<PageHead title={t()('Camera photos')} subtitle={t()('Photos players took in the hotel; a hidden photo is no longer on the website.')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Status')}>
			{#each ['all', 'visible', 'hidden'] as show (show)}
				<a href={`?show=${show}&player=${encodeURIComponent(data.player)}`} class="hk-tab" aria-current={data.filter === show ? 'page' : undefined}>{t()(show)}</a>
			{/each}
		</nav>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

<Panel title={t()('Photos')}>
	{#snippet actions()}
		<form method="GET" class="hk-toolbar" role="search">
			<input type="hidden" name="show" value={data.filter} />
			<label class="hk-search"><Icon name="search" /><input name="player" value={data.player} placeholder={t()('Player name')} aria-label={t()('Player name')} class="hk-input" /></label>
			<button class="hk-btn hk-btn-primary">{t()('Filter')}</button>
		</form>
	{/snippet}
	{#if data.rows.length === 0}
		<Empty text={t()('No photos here.')} />
	{:else}
		<div class="hk-photo-grid">
			{#each data.rows as photo (photo.id)}
				<figure class={['hk-photo', !photo.visible && 'is-hidden']}>
					<a href={photo.url} target="_blank" rel="noopener noreferrer"><img src={photo.url} alt="" loading="lazy" /></a>
					<figcaption>
						<div class="flex items-center justify-between gap-2">
							<strong class="truncate">{photo.username ?? '?'}</strong>
							<span class={['hk-badge', photo.visible ? 'hk-badge-green' : '']}>{photo.visible ? t()('visible') : t()('hidden')}</span>
						</div>
						<p class="hk-help">{formatDateTime(new Date(photo.timestamp * 1000), data.locale)} · {t()('Room')} #{photo.room_id}</p>
						<div class="mt-2 flex gap-2">
							<form method="POST" action={photo.visible ? '?/hide' : '?/show'} {@attach enhance()} class="flex-1">
								<input type="hidden" name="id" value={photo.id} />
								<button class="hk-btn hk-btn-sm w-full">{photo.visible ? t()('Hide') : t()('Show again')}</button>
							</form>
							<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this photo?'))) cancel(); })}>
								<input type="hidden" name="id" value={photo.id} />
								<button class="hk-btn hk-btn-ghost hk-btn-sm hk-danger-text" aria-label={t()('Delete')}>{t()('Delete')}</button>
							</form>
						</div>
					</figcaption>
				</figure>
			{/each}
		</div>
	{/if}
	{#snippet footer()}<Pager page={data.page} more={data.more} />{/snippet}
</Panel>
