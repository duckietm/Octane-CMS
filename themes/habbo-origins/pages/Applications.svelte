<script lang="ts">
	import { page } from '$app/state';
	import { formatDateTime } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ApplicationsData } from '#lib/theme.ts';

	/** habbo-origins' staff or team applications: the open positions as Origins boxes in the group's colour. */
	let { data }: { data: ApplicationsData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const team = $derived(data.kind === 'team');
	const base = $derived(team ? '/community/team-applications' : '/community/staff-applications');
	const title = $derived(team ? t('Team applications') : t('Staff applications'));
</script>

<svelte:head><title>{title} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{title}</h1>
	<p class="ho-lead">{t('Become a part of the :hotel team', { hotel: data.site.hotelName })} · <a href="/community/vacancies">{t('Vacancies')} »</a></p>
	{#if page.url.searchParams.has('applied')}<p class="ho-notice ho-notice-ok" role="status">{t('Your application has been submitted!')}</p>{/if}
	{#if data.positions.length === 0}
		<p class="ho-shop-empty">{t('There is currently no open positions')}</p>
	{:else}
		<ul class="ho-positions">
			{#each data.positions as position (position.id)}
				<li class="ho-panel ho-position">
					<div class="ho-group-head" style:background-color={position.color || undefined}>
						{#if position.badge}<img src={`${data.site.badgesPath}${position.badge}.gif`} alt="" />{/if}
						<div>
							<h2>{position.name}</h2>
							{#if position.groupDescription}<p>{position.groupDescription}</p>{/if}
						</div>
					</div>
					<div class="ho-panel-body">
						<p class="ho-position-text">{position.description}</p>
						{#if position.applyTo}<p class="ho-muted">{t('Apply before')} {formatDateTime(new Date(position.applyTo), data.locale)}</p>{/if}
						{#if position.status}
							<p class="ho-signin-note">{t('You have applied')} ({t(position.status)})</p>
						{:else}
							<a href={`${base}/${position.id}`} class="ho-button ho-button-green">{t('Apply')}</a>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
