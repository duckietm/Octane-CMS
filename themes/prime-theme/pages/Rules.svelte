<script lang="ts">
	import '../css/hubbo-rules.css';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RulesData } from '#lib/theme.ts';

	/**
	 * The Prime rulebook (community/rules/index.blade.php) on /help-center/rules: the hero with the numbers, search,
	 * a jump list of the categories, the principles and every category with its rules.
	 */
	let { data }: { data: RulesData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);

	interface Rule {
		id: number;
		paragraph: string;
		rule: string;
	}
	interface Category {
		id: number;
		name: string;
		description: string;
		badge: string;
		rules: Rule[];
	}
	const categories: Category[] = $derived(data.categories);
	const known: Record<string, [title: string, description: string]> = {
		'general rules': ['General rules', 'Ground rules for fair behaviour, safety and respectful interaction.'],
		'account rules': ['Account & security', 'Rules about accounts, privacy, bans and fair use.'],
		hotel: ['Hotel & rooms', 'Rules for the hotel, rooms, support, reports and technical fairness.']
	};
	const title = (category: Category) => {
		const entry = known[category.name.trim().toLowerCase()];
		return entry ? t(entry[0]) : category.name.trim();
	};
	const description = (category: Category) => {
		const entry = known[category.name.trim().toLowerCase()];
		return entry ? t(entry[1]) : (category.description ?? '').trim() || t('Rules and notes for this area.');
	};

	const rulesCount = $derived(categories.reduce((sum: number, category) => sum + category.rules.length, 0));
	const supportUrl = $derived(data.user ? '/help-center/tickets/create' : '/#login');

	let term = $state('');
	const search = $derived(term.trim().toLowerCase());
	const matches = (category: Category, rule: Rule) =>
		!search || `${title(category)} ${description(category)} ${rule.paragraph} ${rule.rule}`.toLowerCase().includes(search);
</script>

<svelte:head><title>{t('Rules')} - {hotel}</title></svelte:head>

<div class="hp-rulebook-bg" aria-hidden="true"></div>

<section class="hp-rulebook hp-prime-page">
	<div class="hp-rulebook-hero">
		<div class="hp-rulebook-hero__content">
			<span class="hp-rulebook-kicker">{t('Rulebook')}</span>
			<h1>{t('The :hotel rulebook', { hotel })}</h1>
			<p>{t('Clear rules, fair decisions and a safe place for the whole community.')}</p>

			<div class="hp-rulebook-hero__actions">
				<a href="#rules-list" class="hp-rulebook-btn hp-rulebook-btn--primary">{t('View rules')}</a>
				<a href={supportUrl} class="hp-rulebook-btn hp-rulebook-btn--ghost">{t('Report a violation')}</a>
			</div>
		</div>

		<div class="hp-rulebook-hero__panel" aria-label={t('Rulebook status')}>
			<div>
				<strong>{categories.length}</strong>
				<span>{t('Categories')}</span>
			</div>
			<div>
				<strong>{rulesCount}</strong>
				<span>{t('active rules')}</span>
			</div>
		</div>
	</div>

	<div class="hp-rulebook-toolbar">
		<label class="hp-rulebook-search">
			<span>{t('Search the rules')}</span>
			<input type="search" bind:value={term} placeholder={t('e.g. insults, scams, account, credits, rooms, support, ban')} />
		</label>

		<div class="hp-rulebook-jump" aria-label={t('Categories')}>
			{#each categories as category (category.id)}
				<a href={`#category-${category.id}`}>{title(category)}</a>
			{:else}
				<span>{t('No categories yet')}</span>
			{/each}
		</div>
	</div>

	<div class="hp-rulebook-layout" id="rules-list">
		<aside class="hp-rulebook-sidebar" aria-label={t('Rulebook overview')}>
			<strong>{t('The :hotel rulebook', { hotel })}</strong>
			<p>{t('All important rules for a fair, safe and respectful time together in the hotel.')}</p>

			<div class="hp-rulebook-principles">
				<span>{t('Stay fair')}</span>
				<span>{t('Put nobody at risk')}</span>
				<span>{t('Follow staff instructions')}</span>
				<span>{t('No unfair advantages')}</span>
			</div>
		</aside>

		<div class="hp-rulebook-categories">
			{#each categories as category (category.id)}
				{@const visible = category.rules.filter((rule: Rule) => matches(category, rule))}
				{#if !search || visible.length > 0}
					<article class="hp-rulebook-category" id={`category-${category.id}`}>
						<header>
							<div class="hp-rulebook-category__icon">
								{#if category.badge}<img src={`${data.site.badgesPath}${category.badge}.gif`} alt="" />{:else}§{/if}
							</div>
							<div>
								<span>{t('Category')}</span>
								<h2>{title(category)}</h2>
								<p>{description(category)}</p>
							</div>
						</header>

						<div class="hp-rulebook-rules">
							{#each visible as rule (rule.id)}
								<section class="hp-rulebook-rule hp-rulebook-rule--normal">
									<div class="hp-rulebook-rule__number">{rule.paragraph}</div>
									<div class="hp-rulebook-rule__content">
										<div class="hp-rulebook-rule__meta">
											<span>{t('Rule')}</span>
										</div>
										<p>{rule.rule}</p>
									</div>
								</section>
							{/each}
							{#if category.rules.length === 0}
								<div class="hp-rulebook-empty">{t('There are no active rules in this category yet.')}</div>
							{/if}
						</div>
					</article>
				{/if}
			{:else}
				<div class="hp-rulebook-empty hp-rulebook-empty--large">
					<strong>{t('The rulebook is still empty')}</strong>
					<p>{t('There is currently nothing to show here')}</p>
				</div>
			{/each}
		</div>
	</div>
</section>
