<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	/** Addresses several accounts registered or played from, the most shared first, and the accounts on the one opened. */
	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	const when = (seconds: number) => (seconds > 0 ? formatDateTime(new Date(seconds * 1000), data.locale) : '–');
	const link = (params: Record<string, string>) => `?${new URLSearchParams({ kind: data.view.kind, ...(data.view.search ? { q: data.view.search } : {}), ...params })}`;
</script>

<PageHead title={t()('Multi-accounts')} subtitle={t()('Addresses that several accounts registered or played from. Sharing an address is not proof: families, schools and mobile networks share one too.')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Address')}>
			<a href="?kind=ip" class="hk-tab" aria-current={data.view.kind === 'ip' ? 'page' : undefined}>{t()('IP address')}</a>
			<a href="?kind=machine" class="hk-tab" aria-current={data.view.kind === 'machine' ? 'page' : undefined}>{t()('Machine id')}</a>
		</nav>
	{/snippet}
</PageHead>

{#if data.accounts}
	<Panel title={data.view.at ?? ''} subtitle={t()('Accounts on this address. Those at or above your rank are not shown.')} flush>
		{#snippet actions()}<a href={link({})} class="hk-btn">{t()('Close')}</a>{/snippet}
		{#if data.accounts.length === 0}
			<Empty text={t()('No account you may see uses this address.')} />
		{:else}
			<div class="hk-table-wrap">
				<table class="hk-table">
					<thead><tr><th>{t()('Player')}</th><th>{t()('Rank')}</th>{#if data.view.kind === 'ip'}<th>{t()('Found by')}</th>{/if}<th>{t()('Registered')}</th><th>{t()('Last online')}</th></tr></thead>
					<tbody>
						{#each data.accounts as account (account.id)}
							<tr>
								<td>
									<a href={`/housekeeping/users/${account.id}`} class="font-semibold hover:underline">{account.username}</a>
									{#if account.online} <span class="hk-badge hk-badge-green">{t()('Online')}</span>{/if}
									{#if account.banned} <span class="hk-badge hk-badge-red">{t()('Banned')}</span>{/if}
								</td>
								<td class="hk-num">{account.rank}</td>
								{#if data.view.kind === 'ip'}<td>{[account.registered && t()('registration IP'), account.current && t()('last IP')].filter(Boolean).join(', ')}</td>{/if}
								<td>{when(account.created)}</td>
								<td>{when(account.last)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</Panel>
{/if}

<Panel title={t()('Shared addresses')} subtitle={t()('The most shared first. Open one to see its accounts.')} flush>
	{#snippet actions()}
		<form method="GET" class="hk-toolbar" role="search">
			<input type="hidden" name="kind" value={data.view.kind} />
			<label class="hk-search"><Icon name="search" /><input name="q" value={data.view.search} placeholder={t()('Part of an address, or a player name')} aria-label={t()('Search')} class="hk-input" /></label>
			<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
		</form>
	{/snippet}
	{#if data.addresses.length === 0}
		<Empty text={data.view.search ? t()('No shared address matches.') : t()('No address is shared by two accounts or more.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Address')}</th><th class="hk-num">{t()('Accounts')}</th><th class="hk-num">{t()('Online')}</th><th class="hk-num">{t()('Banned')}</th><th>{t()('Players')}</th></tr></thead>
				<tbody>
					{#each data.addresses as row (row.address)}
						<tr aria-current={row.address === data.view.at ? 'true' : undefined} class={row.address === data.view.at ? 'font-semibold' : ''}>
							<td class="hk-mono"><a href={link({ at: row.address, page: String(data.view.page) })} data-sveltekit-noscroll class="hover:underline">{row.address}</a></td>
							<td class="hk-num">{row.accounts}</td>
							<td class="hk-num">{row.online || '–'}</td>
							<td class="hk-num">{#if row.banned}<span class="hk-badge hk-badge-red">{row.banned}</span>{:else}–{/if}</td>
							<td class="hk-muted">{row.names}{#if row.accounts > 5}{' …'}{/if}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Panel>

<Pager page={data.view.page} more={data.more} />
