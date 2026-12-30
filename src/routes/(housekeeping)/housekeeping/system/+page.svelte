<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { formatDateTime } from '#lib/datetime.ts';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import SystemTabs from '#lib/housekeeping/SystemTabs.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** System → Status: each part the website leans on, whether it answers, and how it runs. Each card streams on its own. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const number = (value: number) => value.toLocaleString(data.locale);
	let checking = $state(false);

	const refresh = async () => {
		checking = true;
		await invalidate('housekeeping:status');
		checking = false;
	};

	const megabytes = (bytes: number) => t()(':n MB', { n: number(Math.round(bytes / 1_048_576)) });

	/** Seconds as the largest two units. */
	const duration = (seconds: number) => {
		const d = Math.floor(seconds / 86_400);
		const h = Math.floor((seconds % 86_400) / 3600);
		const m = Math.floor((seconds % 3600) / 60);
		if (d > 0) return t()(':d d :h h', { d, h });
		if (h > 0) return t()(':h h :m min', { h, m });
		return m > 0 ? t()(':m min', { m }) : t()(':s s', { s: seconds });
	};

	/** A sample older than fifteen minutes means the sampler is not running. */
	const fresh = (last: string | null) => last !== null && Date.now() - Date.parse(last) < 15 * 60_000;

	type Tone = 'green' | 'red' | 'amber';
</script>

{#snippet state(tone: Tone, text: string)}
	<span class={`hk-badge hk-badge-${tone}`}><span class="hk-dot"></span>{text}</span>
{/snippet}

{#snippet waiting()}
	<p class="hk-muted text-sm" aria-busy="true">{t()('Checking...')}</p>
{/snippet}

<PageHead title={t()('System')} subtitle={t()('Whether each part of the hotel answers, and how the website is running.')}>
	{#snippet actions()}
		<button type="button" class="hk-btn" onclick={refresh} disabled={checking}>{t()('Check again')}</button>
	{/snippet}
</PageHead>

<SystemTabs />

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

<div class="grid gap-4 md:grid-cols-2">
	{#await data.hotel}
		<Panel title={t()('Hotel')}>{@render waiting()}</Panel>
	{:then hotel}
		<Panel title={t()('Hotel')}>
			{#snippet actions()}
				{#if !hotel.ok}{@render state('red', t()('Not answering'))}
				{:else if hotel.value.rcon === 'up'}{@render state('green', t()('RCON connected'))}
				{:else if hotel.value.rcon === 'down'}{@render state('red', t()('RCON not answering'))}
				{:else}{@render state('amber', t()('RCON not set up'))}{/if}
			{/snippet}
			{#if hotel.ok}
				<dl class="hk-dl"><dt>{t()('Online now')}</dt><dd>{number(hotel.value.online)}</dd></dl>
			{:else}
				<p class="hk-muted text-sm">{t()('The hotel data could not be read.')}</p>
			{/if}
		</Panel>
	{/await}

	{#await Promise.all([data.database, data.migrations])}
		<Panel title={t()('Database')}>{@render waiting()}</Panel>
	{:then [database, migrations]}
		<Panel title={t()('Database')}>
			{#snippet actions()}{@render state(database.ok ? 'green' : 'red', database.ok ? t()('Working') : t()('Not answering'))}{/snippet}
			<dl class="hk-dl">
				{#if database.ok}
					<dt>{t()('Version')}</dt><dd>{database.value.version}</dd>
					<dt>{t()('Response time')}</dt><dd>{t()(':n ms', { n: database.value.ms })}</dd>
				{/if}
				{#if migrations.ok}
					<dt>{t()('Migrations applied')}</dt><dd>{number(migrations.value.applied)}</dd>
					<dt>{t()('Latest migration')}</dt><dd>{migrations.value.last ?? '-'}</dd>
					{#if migrations.value.at}<dt>{t()('Applied')}</dt><dd>{formatDateTime(new Date(migrations.value.at), data.locale)}</dd>{/if}
				{/if}
			</dl>
		</Panel>
	{/await}

	<Panel title={t()('Website')}>
		{#snippet actions()}{@render state('green', t()('Working'))}{/snippet}
		<dl class="hk-dl">
			<dt>{t()('Running for')}</dt><dd>{duration(data.process.uptime)}</dd>
			<dt>Node.js</dt><dd>{data.process.node}</dd>
			<dt>{t()('Memory in use')}</dt><dd>{megabytes(data.process.rss)}</dd>
			<dt>{t()('Of which JavaScript')}</dt><dd>{megabytes(data.process.heap)}</dd>
		</dl>
	</Panel>

	<Panel title={t()('Restart')}>
		{#snippet actions()}{#if data.restart.at !== null}{@render state('amber', t()('Players are warned'))}{/if}{/snippet}
		<dl class="hk-dl">
			<dt>{t()('Players in a game now')}</dt><dd>{number(data.restart.inGames)}</dd>
			{#if data.restart.at !== null}<dt>{t()('Restart at')}</dt><dd>{formatDateTime(new Date(data.restart.at), data.locale)}</dd>{/if}
		</dl>
		<p class="hk-muted my-3 text-sm">{t()('Games stop when the website restarts. Warn the players first: they see a countdown and can not start a new game. When the time is up, restart the website yourself.')}</p>
		{#if data.restart.at !== null}
			<form method="POST" action="?/cancelRestart" {@attach enhance()}><button class="hk-btn">{t()('Remove the warning')}</button></form>
		{:else}
			<form method="POST" action="?/restart" {@attach enhance()} class="flex flex-wrap items-center gap-2">
				<select name="minutes" class="hk-input" style="width: auto" aria-label={t()('Time until the restart')}>
					{#each data.restart.minutes as minutes (minutes)}<option value={minutes} selected={minutes === 5}>{t()(':m min', { m: minutes })}</option>{/each}
				</select>
				<button class="hk-btn hk-btn-primary">{t()('Warn the players')}</button>
			</form>
		{/if}
	</Panel>

	{#await Promise.all([data.sampler, data.errors])}
		<Panel title={t()('Records')}>{@render waiting()}</Panel>
	{:then [sampler, errors]}
		{const recording = $derived(sampler.ok && fresh(sampler.value.last))}
		<Panel title={t()('Records')}>
			{#snippet actions()}{@render state(recording ? 'green' : 'red', recording ? t()('Recording') : t()('Not recording'))}{/snippet}
			<dl class="hk-dl">
				{#if sampler.ok}
					<dt>{t()('Last online count saved')}</dt><dd>{sampler.value.last ? formatDateTime(new Date(sampler.value.last), data.locale) : '-'}</dd>
					<dt>{t()('Online counts kept')}</dt><dd>{number(sampler.value.samples)}</dd>
				{/if}
				{#if errors.ok}
					<dt>{t()('Errors in the last 24 hours')}</dt>
					<dd><a href="/housekeeping/system/errors" class={errors.value.open > 0 ? 'text-red-600' : ''}>{t()(':count · :open open', { count: number(errors.value.lastDay), open: number(errors.value.open) })}</a></dd>
				{/if}
			</dl>
			{#if !sampler.ok}<p class="hk-muted mt-2 text-sm">{t()('The online history is not set up yet: restart the website so its database update runs.')}</p>{/if}
		</Panel>
	{/await}
</div>
