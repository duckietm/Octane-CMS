<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/**
	 * One report: what was sent, the room chat around it (the two players stand out), earlier reports against the same
	 * player and their bans. Taking, releasing and closing go through the emulator; the private messages between the
	 * two are read with a button, and every read is logged.
	 */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const r = $derived(data.report);
	const when = (iso: string) => formatDateTime(new Date(iso), data.locale);
	const STATE: Record<string, string> = { open: 'Open', picked: 'Being handled', closed: 'Closed' };
	const STATE_BADGE: Record<string, string> = { open: 'hk-badge hk-badge-amber', picked: 'hk-badge hk-badge-blue', closed: 'hk-badge' };
	const KIND: Record<string, string> = { chat: 'Chat', im: 'Private message', room: 'Room', panic: 'Panic', forum: 'Group forum', photo: 'Photo', other: 'Other' };
	const PARTY: Record<string, string> = { sender: 'hk-badge hk-badge-blue', reported: 'hk-badge hk-badge-red' };
	const mine = $derived(r.moderator?.id === data.user?.id);
</script>

<PageHead title={t()('Report #:n', { n: r.id })} subtitle={`${t()(KIND[r.kind] ?? r.kind)} · ${when(r.at)}`}>
	{#snippet actions()}<a href="/housekeeping/reports" class="hk-btn">{t()('All reports')}</a>{/snippet}
</PageHead>

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
{#if !data.live && r.state !== 'closed'}
	<div class="hk-alert hk-alert-info mb-4"><span>{t()('The emulator cannot be reached right now: the report can be read, but taking, releasing and closing wait until it runs.')}</span></div>
{/if}

<div class="grid grid-cols-1 gap-5 xl:grid-cols-3">
	<div class="flex flex-col gap-5 xl:col-span-2">
		<Panel title={t()('What was sent')}>
			{#snippet actions()}<span class={STATE_BADGE[r.state]}>{t()(STATE[r.state] ?? r.state)}</span>{/snippet}
			<dl class="hk-dl">
				<dt>{t()('From')}</dt><dd><a href={`/housekeeping/users/${r.sender.id}`}>{r.sender.name ?? `#${r.sender.id}`}</a></dd>
				<dt>{t()('About')}</dt><dd>{#if r.reported}<a href={`/housekeeping/users/${r.reported.id}`}>{r.reported.name ?? `#${r.reported.id}`}</a>{:else}-{/if}</dd>
				<dt>{t()('Topic')}</dt><dd>{r.topic ?? '-'}</dd>
				<dt>{t()('Room')}</dt><dd>{r.roomId ?? '-'}</dd>
				<dt>{t()('Moderator')}</dt><dd>{r.moderator?.name ?? '-'}</dd>
			</dl>
			{#if r.issue}<p class="mt-3 whitespace-pre-wrap">{r.issue}</p>{/if}
		</Panel>

		<Panel title={t()('Room chat around it')} subtitle={t()('Ten minutes before the report, two after')} flush>
			{#if data.roomChat.length === 0}
				<Empty text={t()('No room chat around this report.')} />
			{:else}
				<ul class="hk-feed max-h-96 overflow-y-auto">
					{#each data.roomChat as line (line.id)}
						<li class="flex-col items-start">
							<span class="hk-muted text-xs">{when(line.at)} · {#if line.party}<span class={PARTY[line.party]}>{line.from}</span>{:else}{line.from}{/if}</span>
							<span class="whitespace-pre-wrap">{line.message}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</Panel>

		{#if r.reported && data.mayReadPrivate}
			<Panel title={t()('Private messages between the two')} subtitle={t()('The day before the report. Every read is kept in the housekeeping log.')} flush>
				{#if form && 'conversation' in form && form.conversation}
					{#if form.conversation.length === 0}
						<Empty text={t()('No private messages between them in that time.')} />
					{:else}
						<ul class="hk-feed max-h-96 overflow-y-auto">
							{#each form.conversation as line (line.id)}
								<li class="flex-col items-start"><span class="hk-muted text-xs">{when(line.at)} · {line.from}</span><span class="whitespace-pre-wrap">{line.message}</span></li>
							{/each}
						</ul>
					{/if}
				{:else}
					<form method="POST" action="?/conversation" {@attach enhance()} class="p-4"><button class="hk-btn">{t()('Read the private messages')}</button></form>
				{/if}
			</Panel>
		{/if}
	</div>

	<div class="flex flex-col gap-5">
		{#if r.state !== 'closed'}
			<Panel title={t()('Handle it')}>
				<div class="flex flex-col gap-3">
					{#if r.state === 'open'}
						<form method="POST" action="?/take" {@attach enhance()}><button class="hk-btn hk-btn-primary w-full" disabled={!data.live}>{t()('Take this report')}</button></form>
					{:else if mine}
						<form method="POST" action="?/release" {@attach enhance()}><button class="hk-btn w-full" disabled={!data.live}>{t()('Release it')}</button></form>
					{/if}
					<form method="POST" action="?/close" {@attach enhance()} class="flex flex-col gap-2">
						<label class="hk-field">
							<span class="hk-label">{t()('Close as')}</span>
							<select name="verdict" class="hk-input">
								<option value="resolved">{t()('Resolved')}</option>
								<option value="useless">{t()('Not useful')}</option>
								<option value="abusive">{t()('Abusive (a false report)')}</option>
							</select>
						</label>
						<button class="hk-btn" disabled={!data.live}>{t()('Close the report')}</button>
					</form>
					{#if r.reported && data.mayBan}<a href={`/housekeeping/users/${r.reported.id}`} class="hk-btn hk-btn-danger">{t()('Sanction :name', { name: r.reported.name ?? '' })}</a>{/if}
				</div>
			</Panel>
		{/if}

		{#if r.reported}
			<Panel title={t()('Earlier reports about :name', { name: r.reported.name ?? '' })} flush>
				{#if data.earlier.length === 0}
					<Empty text={t()('None.')} />
				{:else}
					<ul class="hk-feed">
						{#each data.earlier as report (report.id)}
							<li><a href={`/housekeeping/reports/${report.id}`}>#{report.id}</a><span class="hk-muted text-xs">{when(report.at)} · {t()(STATE[report.state] ?? report.state)}</span></li>
						{/each}
					</ul>
				{/if}
			</Panel>
			<Panel title={t()('Bans')} flush>
				{#if data.bans.length === 0}
					<Empty text={t()('No bans.')} />
				{:else}
					<ul class="hk-feed">
						{#each data.bans as ban (ban.id)}
							<li class="flex-col items-start">
								<span><span class={ban.active ? 'hk-badge hk-badge-red' : 'hk-badge'}>{ban.active ? t()('Active') : t()('Ended')}</span> <span class="hk-mono text-xs">{ban.type}</span></span>
								<span class="hk-muted text-xs">{ban.ban_reason}</span>
							</li>
						{/each}
					</ul>
				{/if}
			</Panel>
		{/if}
	</div>
</div>
