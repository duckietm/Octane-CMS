<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** Stripe top-ups: what was started, paid and credited; open or held payments can be checked at Stripe again. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const tone: Record<string, string> = { COMPLETED: 'hk-badge-green', CREATED: '', PENDING: 'hk-badge-amber', FAILED: 'hk-badge-amber', EXPIRED: '', REVIEW: 'hk-badge-red', CANCELLED: 'hk-badge-amber', REFUNDED: 'hk-badge-red' };
</script>

<PageHead title={t()('Stripe top-ups')} subtitle={data.configured ? t()('Payments players made by card (Stripe Checkout) for their shop balance. Mode: :mode.', { mode: data.mode }) : t()('Stripe is off: set STRIPE_SECRET_KEY (and STRIPE_MODE) in the environment.')}>
	{#snippet actions()}
		<a href="/housekeeping/shop" class="hk-btn"><Icon name="back" />{t()('Shop')}</a>
		<nav class="hk-tabs" aria-label={t()('Status')}>
			{#each data.statuses as status (status)}
				<a href={`?status=${status}`} class="hk-tab" aria-current={data.status === status ? 'page' : undefined}>{t()(status.toLowerCase())}</a>
			{/each}
		</nav>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

<Panel title={t()('Payments')} flush>
	{#if data.rows.length === 0}
		<Empty text={t()('No top-ups here.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Player')}</th><th class="hk-num">{t()('Amount')}</th><th>{t()('Status')}</th><th>{t()('Session')}</th><th>{t()('Created')}</th><th>{t()('Credited')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each data.rows as row (row.id)}
						<tr>
							<td class="hk-top font-semibold">{row.username ?? `#${row.user_id}`}</td>
							<td class="hk-top hk-num whitespace-nowrap">{row.money}{#if row.bonusMoney}<br /><span class="hk-muted text-xs">+ {row.bonusMoney}</span>{/if}</td>
							<td class="hk-top"><span class={['hk-badge', tone[row.status ?? ''] ?? '']}>{row.status ?? '?'}</span>{#if row.description}<p class="hk-help mt-1">{row.description}</p>{/if}</td>
							<td class="hk-top hk-mono text-xs break-all">{row.session_id ?? '–'}{#if row.payment_intent}<br /><span class="hk-muted">{row.payment_intent}</span>{/if}</td>
							<td class="hk-top text-xs whitespace-nowrap">{row.created_at ? formatDateTime(new Date(row.created_at), data.locale) : ''}</td>
							<td class="hk-top text-xs whitespace-nowrap">{row.credited_at ? formatDateTime(new Date(row.credited_at), data.locale) : '–'}</td>
							<td class="hk-top hk-actions">
								{#if !row.credited_at && row.session_id && data.configured}
									<form method="POST" action="?/reconcile" {@attach enhance()}><input type="hidden" name="session" value={row.session_id} /><button class="hk-btn hk-btn-sm">{t()('Check at Stripe')}</button></form>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	{#if data.pages > 1}
		<div class="hk-pager">
			{#if data.page > 1}<a href={`?status=${data.status}&page=${data.page - 1}`} class="hk-btn hk-btn-sm">&larr; {t()('Previous')}</a>{:else}<span></span>{/if}
			<span>{data.page} / {data.pages}</span>
			{#if data.page < data.pages}<a href={`?status=${data.status}&page=${data.page + 1}`} class="hk-btn hk-btn-sm">{t()('Next')} &rarr;</a>{:else}<span></span>{/if}
		</div>
	{/if}
</Panel>
