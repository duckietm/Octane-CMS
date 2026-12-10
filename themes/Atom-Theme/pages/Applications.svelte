<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { page } from '$app/state';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ApplicationsData } from '#lib/theme.ts';

	let { data }: { data: ApplicationsData } = $props();
	const t = useTranslator();
	const team = $derived(data.kind === 'team');
	const base = $derived(team ? '/community/team-applications' : '/community/staff-applications');
	const title = $derived(team ? t()('Team applications') : t()('Staff applications'));
</script>

<svelte:head><title>{title} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4">
	<ContentCard icon="friends-icon" {title} subtitle={t()('Become a part of the :hotel team', { hotel: data.site.hotelName })}>
		<Notice success={page.url.searchParams.has('applied') ? t()('Your application has been submitted!') : null} />
		{#if data.positions.length === 0}<p class="text-gray-500">{t()('There is currently no open positions')}</p>{/if}
	</ContentCard>

	<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
		{#each data.positions as position (position.id)}
			<article class="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm dark:bg-gray-800 dark:text-gray-200">
				<div class="flex items-center gap-3 rounded p-3 text-white" style:background-color={position.color ?? '#327fa8'}>
					{#if position.badge}<img src={`${data.site.badgesPath}${position.badge}.gif`} alt="" />{/if}
					<div>
						<h2 class="font-semibold">{position.name}</h2>
						{#if position.groupDescription}<p class="text-sm text-white/80">{position.groupDescription}</p>{/if}
					</div>
				</div>
				<p class="whitespace-pre-line text-sm">{position.description}</p>
				{#if position.applyTo}<p class="text-xs text-gray-500">{t()('Apply before')} {formatDateTime(new Date(position.applyTo), data.locale)}</p>{/if}
				{#if position.status}
					<p class="rounded bg-gray-100 p-2 text-center text-sm font-semibold dark:bg-gray-900">{t()('You have applied')} ({t()(position.status)})</p>
				{:else}
					<a href={`${base}/${position.id}`} class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 text-center font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Apply')}</a>
				{/if}
			</article>
		{/each}
	</div>
</div>
