<script lang="ts">
	import '../css/hubbo-applications.css';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { VacanciesData } from '#lib/theme.ts';
	import { formatDate } from './prime';
	import { applyLink, kindLabel, statusLabel } from './community-2-applications';

	/**
	 * The Prime application portal (community/applications/index.blade.php): the hero with the numbers, the filter
	 * tabs (all / staff ranks / teams: the vacancies, staff applications and team applications pages), a card per open
	 * position and the side cards with the steps and the player's own applications.
	 */
	type Position = VacanciesData['positions'][number];

	let { positions, site, locale, filter }: { positions: Position[]; site: VacanciesData['site']; locale: string; filter: 'all' | 'rank' | 'team' } = $props();

	const translate = useTranslator();
	const t = $derived(translate());

	const count = (kind: 'rank' | 'team') => (filter === 'all' || filter === kind ? String(positions.filter((position) => position.kind === kind).length) : '—');
	const mine = $derived(positions.filter((position) => position.status !== null));
	const deadline = (position: Position) => (position.applyTo ? t('Until :date', { date: formatDate(locale, position.applyTo) }) : t('No deadline'));
</script>

<div class="hp-ascend-bg" aria-hidden="true"></div>

<div class="hp-ascend-shell hp-prime-page">
	<section class="hp-ascend-hero">
		<div class="hp-ascend-hero__content">
			<span class="hp-ascend-kicker"><i></i> {t('Join the team')}</span>
			<h1>{t('Application portal')}</h1>
			<p>{t('Your way into the team: open areas, clear requirements, a transparent review and a status that stays visible in the portal at any time.')}</p>

			<div class="hp-ascend-actions">
				<a class="hp-ascend-btn hp-ascend-btn--primary" href="#open-positions">{t('View open positions')}</a>
				<a class="hp-ascend-btn hp-ascend-btn--ghost" href="#my-applications">{t('My applications')}</a>
			</div>
		</div>

		<div class="hp-ascend-hero__panel">
			<div class="hp-ascend-orb">
				<span>{site.hotelName}</span>
				<strong>{t('Team')}</strong>
				<small>{t('Apply. Review. Rise.')}</small>
			</div>
			<div class="hp-ascend-stat-grid">
				<div><strong>{positions.length}</strong><span>{t('open')}</span></div>
				<div><strong>{count('rank')}</strong><span>{t('Staff')}</span></div>
				<div><strong>{count('team')}</strong><span>{t('Teams')}</span></div>
				<div><strong>{mine.length}</strong><span>{t('by you')}</span></div>
			</div>
		</div>
	</section>

	{#if page.url.searchParams.has('applied')}
		<div class="hp-ascend-alert hp-ascend-alert--success">{t('Your application has been submitted!')}</div>
	{/if}

	<section class="hp-ascend-tabs" aria-label={t('Application filter')}>
		<a class={[filter === 'all' && 'is-active']} href="/community/vacancies">{t('All')}</a>
		<a class={[filter === 'rank' && 'is-active']} href="/community/staff-applications">{t('Staff ranks')}</a>
		<a class={[filter === 'team' && 'is-active']} href="/community/team-applications">{t('Teams')}</a>
	</section>

	<section id="open-positions" class="hp-ascend-grid">
		<div class="hp-ascend-main">
			<div class="hp-ascend-section-head">
				<div>
					<span>{t('Open application rounds')}</span>
					<h2>{t('Choose the area that suits you.')}</h2>
				</div>
				<small>{t(':count areas found', { count: positions.length })}</small>
			</div>

			<div class="hp-ascend-card-grid">
				{#each positions as position (`${position.kind}-${position.id}`)}
					<article class={['hp-ascend-position is-open', position.status && 'has-application']}>
						<div class="hp-ascend-position__top">
							<span class="hp-ascend-position__badge" style:--accent={position.color ?? '#8edb32'}>
								{#if position.badge}
									<img src={`${site.badgesPath}${position.badge}.gif`} alt="" />
								{:else}
									<b>{position.kind === 'rank' ? 'S' : 'T'}</b>
								{/if}
							</span>
							<div>
								<small>{t(kindLabel(position.kind))}</small>
								<h3>{position.name}</h3>
								{#if position.groupDescription}<p>{position.groupDescription}</p>{/if}
							</div>
						</div>

						<div class="hp-ascend-position__meta">
							<span class="hp-ascend-pill hp-ascend-pill--open">{t('Open')}</span>
							<span>{deadline(position)}</span>
						</div>

						<p class="hp-ascend-position__description">{position.description}</p>

						<div class="hp-ascend-position__footer">
							{#if position.status}
								<span class={['hp-ascend-status', `hp-ascend-status--${position.status}`]}>{t(statusLabel(position.status))}</span>
								<a class="hp-ascend-link" href={applyLink(position)}>{t('Learn more')}</a>
							{:else}
								<a class="hp-ascend-btn hp-ascend-btn--small" href={applyLink(position)}>{t('Apply now')}</a>
							{/if}
						</div>
					</article>
				{:else}
					<div class="hp-ascend-empty">
						<span>✦</span>
						<strong>{t('There is currently no open positions')}</strong>
						<p>{t('As soon as new areas open applications, they appear here automatically.')}</p>
					</div>
				{/each}
			</div>
		</div>

		<aside class="hp-ascend-side" id="my-applications">
			<div class="hp-ascend-side-card">
				<span>{t('How it works')}</span>
				<h3>{t('3 steps to the review')}</h3>
				<ol class="hp-ascend-steps">
					<li><b>1</b><span><strong>{t('Choose an area')}</strong><small>{t('Pick a staff rank or a community team.')}</small></span></li>
					<li><b>2</b><span><strong>{t('Write your application')}</strong><small>{t('Tell us about your motivation, experience, availability and strengths.')}</small></span></li>
					<li><b>3</b><span><strong>{t('Follow your status')}</strong><small>{t('Your status stays visible in the portal.')}</small></span></li>
				</ol>
			</div>

			<div class="hp-ascend-side-card">
				<span>{t('My applications')}</span>
				<h3>{t('Your status')}</h3>
				<div class="hp-ascend-application-list">
					{#each mine as position (`${position.kind}-${position.id}`)}
						<div class="hp-ascend-application-item">
							<strong>{position.name}</strong>
							<span class={['hp-ascend-status', `hp-ascend-status--${position.status}`]}>{t(statusLabel(position.status))}</span>
						</div>
					{:else}
						<p class="hp-ascend-muted">{t('You have not submitted an application yet.')}</p>
					{/each}
				</div>
			</div>
		</aside>
	</section>
</div>

<style>
	@media (min-width: 1101px) {
		:global(.hp-ascend-card-grid > .hp-ascend-position:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}
		:global(.hp-ascend-card-grid > .hp-ascend-position:last-child:nth-child(odd) .hp-ascend-position__description) {
			max-width: 72%;
		}
	}
</style>
