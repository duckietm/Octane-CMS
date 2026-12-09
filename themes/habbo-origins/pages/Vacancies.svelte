<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { VacanciesData } from '#lib/theme.ts';

	/** habbo-origins' vacancies: why to join as three paper cards, then every open staff and team position. */
	let { data }: { data: VacanciesData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const pillars: [image: string, title: string, text: string][] = [
		['team-work', 'Team work', 'Working together with your colleagues leads to growth and success for everyone.'],
		['learn', 'Learn with us', 'You do not have to know everything, as long as you are open to learning new things!'],
		['fun', 'Have fun', 'In the end it is all about joy and laughter!']
	];
	const applyLink = (position: VacanciesData['positions'][number]) => `/community/${position.kind === 'team' ? 'team' : 'staff'}-applications/${position.id}`;
</script>

<svelte:head><title>{t(':hotel vacancies', { hotel })}</title></svelte:head>

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{t(':hotel vacancies', { hotel })}</h1>
	<p class="ho-lead">{t('At :hotel we work day and night to make everything great. We can only do that together, with our whole team and the friends who help us. Do you want to help make :hotel an amazing place too? Join us!', { hotel })}</p>

	<ul class="ho-pillars">
		{#each pillars as [image, title, text] (image)}
			<li class="ho-card">
				<img src={`/assets/images/vacancies/${image}.png`} alt="" />
				<b>{t(title)}</b>
				<span>{t(text)}</span>
			</li>
		{/each}
	</ul>

	<h2 class="ho-title ho-community-sub">{t('Available vacancies')}</h2>
	{#if data.positions.length === 0}
		<p class="ho-shop-empty">{t('There is currently no open positions')}</p>
	{:else}
		<ul class="ho-positions">
			{#each data.positions as position (`${position.kind}-${position.id}`)}
				<li class="ho-panel ho-position">
					<div class="ho-group-head" style:background-color={position.color || undefined}>
						{#if position.badge}<img src={`${data.site.badgesPath}${position.badge}.gif`} alt="" />{/if}
						<div>
							<h3>{position.name}</h3>
							<p>{position.kind === 'team' ? t('Team') : t('Staff')}{#if position.applyTo}{' · '}{t('Until :date', { date: formatDay(new Date(position.applyTo), data.locale) })}{/if}</p>
						</div>
					</div>
					<div class="ho-panel-body">
						<p class="ho-position-text">{position.description}</p>
						{#if position.status}
							<p class="ho-signin-note">{t('You have already applied')}</p>
						{:else}
							<a href={applyLink(position)} class="ho-button ho-button-green">{t('Apply')}</a>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
