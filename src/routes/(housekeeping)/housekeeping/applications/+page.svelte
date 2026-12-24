<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const tone: Record<string, string> = { pending: 'hk-badge-amber', approved: 'hk-badge-green', rejected: 'hk-badge-red' };
</script>

<PageHead title={t()('Applications')} subtitle={t()('Staff and team applications from the vacancies pages.')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Status')}>
			{#each ['pending', 'approved', 'rejected', 'all'] as status (status)}
				<a href={`?status=${status}`} class="hk-tab" aria-current={data.status === status ? 'page' : undefined}>{t()(status)}</a>
			{/each}
		</nav>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#each data.applications as application (application.id)}
	<Panel title={application.username ?? '?'} subtitle={`${application.kind === 'team' ? t()('team') : t()('rank')}: ${application.target ?? '?'} · ${application.createdAt ? formatDateTime(new Date(application.createdAt), data.locale) : ''}`}>
		{#snippet actions()}<span class={['hk-badge', tone[application.status]]}>{t()(application.status)}</span>{/snippet}
		<p class="whitespace-pre-line">{application.content}</p>
		{#snippet footer()}
			{#if application.kind === 'rank' && application.status === 'approved' && !application.mayPromote && application.userRank !== application.rankId}<span class="hk-help mr-auto self-center">{t()('Give the rank on the player page.')}</span>{/if}
			{#if application.status !== 'rejected'}
				<form method="POST" action="?/reject" {@attach enhance()}><input type="hidden" name="id" value={application.id} /><button class="hk-btn">{t()('Reject')}</button></form>
			{/if}
			{#if application.status !== 'approved'}
				<form method="POST" action="?/approve" {@attach enhance()}><input type="hidden" name="id" value={application.id} /><button class={['hk-btn', !application.mayPromote && 'hk-btn-success']}>{t()(application.mayPromote ? 'Approve only' : 'Approve')}</button></form>
			{/if}
			{#if application.mayPromote}
				<form method="POST" action="?/promote" {@attach enhance()}><input type="hidden" name="id" value={application.id} /><button class="hk-btn hk-btn-success">{t()(application.status === 'approved' ? 'Give the rank: :rank' : 'Approve and give the rank: :rank', { rank: application.target ?? '' })}</button></form>
			{/if}
		{/snippet}
	</Panel>
{:else}
	<div class="hk-card"><Empty text={t()('No applications here.')} /></div>
{/each}
