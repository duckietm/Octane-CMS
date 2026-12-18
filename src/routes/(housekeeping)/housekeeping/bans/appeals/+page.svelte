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
	const when = (seconds: number) => formatDateTime(new Date(seconds * 1000), data.locale);
	const tone: Record<string, string> = { pending: 'hk-badge-amber', accepted: 'hk-badge-green', rejected: 'hk-badge-red' };
</script>

<PageHead title={t()('Ban appeals')} subtitle={t()('Banned players appeal from the ban page; they read your answer there.')}>
	{#snippet actions()}
		<a href="/housekeeping/bans" class="hk-btn">{t()('Bans')}</a>
		<nav class="hk-tabs" aria-label={t()('Status')}>
			{#each ['pending', 'accepted', 'rejected', 'all'] as status (status)}
				<a href={`?status=${status}`} class="hk-tab" aria-current={data.status === status ? 'page' : undefined}>{t()(status)}</a>
			{/each}
		</nav>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#each data.appeals as appeal (appeal.id)}
	<Panel title={appeal.username ?? '?'} subtitle={`${t()('Appealed')}: ${when(appeal.createdAt)}`}>
		{#snippet actions()}
			<a href={`/housekeeping/users/${appeal.userId}`} class="hk-btn hk-btn-sm">{t()('Player page')}</a>
			<span class={['hk-badge', tone[appeal.status]]}>{t()(appeal.status)}</span>
		{/snippet}

		{#if appeal.ban}
			<dl class="hk-dl mb-4">
				<dt>{t()('Ban')}</dt><dd>{appeal.ban.type} · {when(appeal.ban.since)}</dd>
				<dt>{t()('Reason')}</dt><dd>{appeal.ban.reason || '-'}</dd>
				<dt>{t()('Until')}</dt><dd>{when(appeal.ban.expires)}{#if !appeal.ban.running} <span class="hk-badge">{t()('ended')}</span>{/if}</dd>
			</dl>
		{:else}
			<p class="hk-help mb-4">{t()('The ban no longer exists.')}</p>
		{/if}

		<p class="whitespace-pre-line">{appeal.message}</p>

		{#if appeal.status !== 'pending'}
			<div class={['hk-alert mt-4', appeal.status === 'accepted' ? 'hk-alert-success' : 'hk-alert-info']}>
				<span>
					<strong>{appeal.status === 'accepted' ? t()('Accepted') : t()('Rejected')}</strong>
					{appeal.staff ? `${t()('by')} ${appeal.staff}` : ''}{appeal.decidedAt ? ` · ${when(appeal.decidedAt)}` : ''}
					{#if appeal.status === 'rejected'} · {appeal.retryAfter ? t()('may appeal again from :date', { date: when(appeal.retryAfter) }) : t()('may not appeal this ban again')}{/if}
					{#if appeal.reply}<br /><span class="whitespace-pre-line">{appeal.reply}</span>{/if}
				</span>
			</div>
		{/if}

		{#if appeal.mayDecide}
			<form method="POST" use:enhance class="mt-4 flex flex-col gap-3 border-t border-[var(--hk-border)] pt-4">
				<input type="hidden" name="id" value={appeal.id} />
				<label class="hk-label" for={`reply-${appeal.id}`}>{t()('Answer for the player (optional)')}</label>
				<textarea id={`reply-${appeal.id}`} name="reply" rows="3" maxlength={data.replyMax} class="hk-input h-auto py-2"></textarea>
				<div class="flex flex-wrap items-center justify-end gap-2">
					<label class="hk-help" for={`retry-${appeal.id}`}>{t()('If rejected, may appeal again')}</label>
					<select id={`retry-${appeal.id}`} name="retry" class="hk-input w-auto">
						{#each data.retryDays as days (days)}
							<option value={days}>{days === 0 ? t()('never') : t()('after :n days', { n: days })}</option>
						{/each}
					</select>
					<button formaction="?/reject" class="hk-btn">{t()('Reject')}</button>
					<button formaction="?/accept" class="hk-btn hk-btn-success">{t()('Accept and lift the ban')}</button>
				</div>
			</form>
		{:else if appeal.status === 'pending'}
			<p class="hk-help mt-4">{t()('Only staff above this player\'s rank can answer.')}</p>
		{/if}
	</Panel>
{:else}
	<div class="hk-card"><Empty text={t()('No appeals here.')} /></div>
{/each}
