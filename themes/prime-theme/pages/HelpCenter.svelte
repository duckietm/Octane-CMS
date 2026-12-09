<script lang="ts">
	import '../components/help-prime.css';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpCenterData } from '#lib/theme.ts';
	import { HELP_ICONS, plainText, shorten, ticketReference, type HelpIcon } from '../components/help-icons';
	import { timeAgo } from '../components/prime';

	/**
	 * The Prime help center (help-center/index.blade.php, "Horizon"): the hero with the live search, the help
	 * categories, the help articles (the CMS help center boxes, opened in place), the player's latest tickets, the
	 * rules as the quick answers and the "still need help?" call. Signed-in players only (visitors go to the rules).
	 */
	let { data }: { data: HelpCenterData } = $props();

	// What the help center route loads (help center boxes, rule categories), spelled out for the type checker.
	type Box = { id: number; name: string; content: string; imageUrl: string | null; buttonText: string | null; buttonUrl: string | null; buttonColor: string | null; buttonBorderColor: string | null; small: boolean };
	type RuleCategory = { id: number; name: string; description: string | null; rules: { id: number; paragraph: string; rule: string }[] };

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);

	// The Prime look gives every category its own colour and icon; the CMS categories have none, so they take turns.
	const ACCENTS = ['#8edb32', '#35bdf3', '#f5bd2c', '#c35af2', '#f2b62c', '#52d6e7'];
	const ICONS: HelpIcon[] = ['account', 'game', 'shield', 'support', 'shop', 'technical'];

	const boxes = $derived(
		(data.boxes as Box[]).map((box, index) => ({ ...box, key: `box-${box.id}`, accent: ACCENTS[index % ACCENTS.length], icon: ICONS[index % ICONS.length], text: plainText(box.content) }))
	);
	const rules = $derived((data.ruleCategories as RuleCategory[]).map((category) => ({ ...category, key: `rules-${category.id}` })));
	const ruleColumns = $derived([0, 1].map((column) => rules.map((rule, order) => ({ rule, order })).filter((entry) => entry.order % 2 === column)));

	// One article and one quick answer open at a time (horizon-help-center.js).
	let openArticle = $state<string | null>(null);
	let openRule = $state<string | null>(null);

	// The live search over the categories, articles and rules.
	let query = $state('');
	let searchOpen = $state(false);
	let searchInput = $state<HTMLInputElement>();
	const normalise = (text: string) => text.toLocaleLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim();
	const matches = $derived.by(() => {
		const needle = normalise(query);
		if (needle.length < 2) return [];
		const found: { key: string; title: string; kind: 'article' | 'rule' }[] = [];
		for (const box of boxes) if (normalise(`${box.name} ${box.text}`).includes(needle)) found.push({ key: box.key, title: box.name, kind: 'article' });
		for (const category of rules)
			if (normalise(`${category.name} ${category.description ?? ''} ${category.rules.map((rule) => rule.rule).join(' ')}`).includes(needle)) found.push({ key: category.key, title: category.name, kind: 'rule' });
		return found.slice(0, 8);
	});

	const show = (key: string, kind: 'article' | 'rule') => {
		if (kind === 'article') openArticle = key;
		else openRule = key;
		searchOpen = false;
		setTimeout(() => document.getElementById(key)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 20);
	};

	const focusSearch = () => {
		searchOpen = false;
		document.querySelector('.hp-horizon-hero')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
		setTimeout(() => searchInput?.focus({ preventScroll: true }), 450);
	};

	const avatar = $derived(`${data.site.avatarImager}${data.user?.look ?? ''}&direction=2&head_direction=2&gesture=sml`);
	const deleted = $derived(page.url.searchParams.has('deleted'));
</script>

<svelte:head><title>{t('Help center')} - {hotel}</title></svelte:head>

<svelte:window
	onclick={(event) => {
		if (!(event.target as HTMLElement).closest('.hp-horizon-search-shell')) searchOpen = false;
	}}
	onresize={() => (searchOpen = false)}
/>

{#snippet icon(key: HelpIcon)}
	<svg viewBox="0 0 24 24" aria-hidden="true"><path d={HELP_ICONS[key]} /></svg>
{/snippet}

<section class="hp-horizon hp-prime-page">
	<div class="hp-horizon__background" aria-hidden="true"></div>
	<div class="hp-horizon__glow hp-horizon__glow--left" aria-hidden="true"></div>
	<div class="hp-horizon__glow hp-horizon__glow--right" aria-hidden="true"></div>

	<div class="hp-container hp-horizon__content">
		<section class="hp-horizon-hero hp-reveal">
			<div class="hp-horizon-hero__copy">
				<span class="hp-horizon-kicker"><i></i> {t(':hotel help center', { hotel })}</span>
				<h1>{t('How can we help you?')}</h1>
				<p>{t('Find answers to common questions and helpful guides, and create a support ticket if you need more help.')}</p>

				<div class="hp-horizon-search-shell">
					<form
						class="hp-horizon-search"
						role="search"
						onsubmit={(event) => {
							event.preventDefault();
							if (matches[0]) show(matches[0].key, matches[0].kind);
						}}
					>
						<button class="hp-horizon-search__submit" type="submit" aria-label={t('Start search')}>{@render icon('search')}</button>
						<input
							bind:this={searchInput}
							bind:value={query}
							type="search"
							name="q"
							placeholder={t('Search for help articles, rules or topics...')}
							autocomplete="off"
							role="combobox"
							aria-autocomplete="list"
							aria-controls="horizon-search-results"
							aria-expanded={searchOpen && query.trim().length >= 2}
							oninput={() => (searchOpen = true)}
							onfocus={() => (searchOpen = true)}
							onkeydown={(event) => {
								if (event.key === 'Escape') {
									searchOpen = false;
									event.currentTarget.blur();
								}
							}}
						/>
					</form>

					<div
						id="horizon-search-results"
						class="hp-horizon-search-results"
						role="listbox"
						aria-label={t('Search results')}
						hidden={!(searchOpen && normalise(query).length >= 2)}
					>
						<strong>{t('Search results')}</strong>
						<div>
							{#each matches as match (match.key)}
								<a
									href={`#${match.key}`}
									role="option"
									aria-selected="false"
									onclick={(event) => {
										event.preventDefault();
										show(match.key, match.kind);
									}}><span>{match.title}</span><b>→</b></a
								>
							{/each}
						</div>
						<p hidden={matches.length > 0}>{t('No matching topics found.')}</p>
					</div>
				</div>

				<div class="hp-horizon-hero__actions">
					<a class="hp-horizon-button hp-horizon-button--primary" href="/help-center/tickets/create">{@render icon('ticket')}<span>{t('Create a ticket')}</span></a>
					<a class="hp-horizon-button hp-horizon-button--secondary" href="#meine-tickets">{@render icon('support')}<span>{t('My tickets')}</span></a>
				</div>
			</div>

			<div class="hp-horizon-hero__art" aria-hidden="true">
				<img src="/themes/prime-theme/images/help-center/horizon-support-desk.png" alt="" />
			</div>
		</section>

		{#if deleted}<p class="hp-help-flash" role="status"><span>✓</span> {t('The ticket has been deleted!')}</p>{/if}

		{#if boxes.length}
			<section class="hp-horizon-categories" aria-label={t('Help categories')}>
				{#each boxes as box (box.id)}
					<a
						class="hp-horizon-category hp-reveal"
						style:--horizon-accent={box.accent}
						href={`#${box.key}`}
						onclick={(event) => {
							event.preventDefault();
							show(box.key, 'article');
						}}
					>
						<span class="hp-horizon-category__icon">
							{#if box.imageUrl}<img src={box.imageUrl} alt="" />{:else}{@render icon(box.icon)}{/if}
						</span>
						<strong>{box.name}</strong>
						<p>{shorten(box.text, 90)}</p>
						<span class="hp-horizon-category__footer">
							<small>{t('Discover topics')}</small>
							<b>→</b>
						</span>
					</a>
				{/each}
			</section>
		{/if}

		<div class="hp-horizon-main-grid">
			<section class="hp-horizon-panel hp-horizon-articles" id="beliebte-artikel">
				<header class="hp-horizon-panel__head">
					<div>
						<span class="hp-horizon-panel__icon">★</span>
						<div>
							<h2>{t('Popular help articles')}</h2>
							<p>{t('Quick answers to common questions.')}</p>
						</div>
					</div>
					<button type="button" onclick={focusSearch}>{t('Show all articles')}</button>
				</header>

				<div class="hp-horizon-article-grid">
					{#each boxes as box (box.id)}
						<details
							class="hp-horizon-article"
							id={box.key}
							style:--horizon-accent={box.accent}
							open={openArticle === box.key}
							ontoggle={(event) => {
								if (event.currentTarget.open) openArticle = box.key;
								else if (openArticle === box.key) openArticle = null;
							}}
						>
							<summary>
								<span class="hp-horizon-article__icon">{@render icon(box.icon)}</span>
								<span class="hp-horizon-article__copy">
									<strong>{box.name}</strong>
									<small>{shorten(box.text, 110)}</small>
								</span>
								{#if box.small}<b>{t('Info')}</b>{/if}
								<i>⌄</i>
							</summary>
							<div class="hp-horizon-article__answer">
								<!-- Cleaned on the server. -->
								<div class="hp-help-box-content">{@html box.content}</div>
								{#if box.buttonText && box.buttonUrl}
									<a href={box.buttonUrl} class="hp-help-box-button" style:background-color={box.buttonColor} style:border-color={box.buttonBorderColor}>{box.buttonText}</a>
								{/if}
							</div>
						</details>
					{:else}
						<div class="hp-horizon-article-empty">
							<span>{@render icon('support')}</span>
							<div>
								<strong>{t('No help articles yet')}</strong>
								<p>{t('Create a ticket and our team will help you personally.')}</p>
							</div>
						</div>
					{/each}
				</div>

				<button class="hp-horizon-more" type="button" onclick={focusSearch}>{t('Search more articles')} <span>⌄</span></button>
			</section>

			<section class="hp-horizon-panel hp-horizon-tickets" id="meine-tickets">
				<header class="hp-horizon-panel__head">
					<div>
						<span class="hp-horizon-panel__icon">⌁</span>
						<div>
							<h2>{t('Support tickets')}</h2>
							<p>{t('Submit a ticket and keep an eye on its status.')}</p>
						</div>
					</div>
					{#if data.manage}
						<a href="/help-center/tickets/all">{t('Management')}</a>
					{:else}
						<a href="/help-center/tickets/create">{t('New ticket')}</a>
					{/if}
				</header>

				<div class={['hp-horizon-ticket-list', data.mine.length === 0 && 'hp-horizon-ticket-list--empty']}>
					{#each data.mine as ticket (ticket.id)}
						<a href={`/help-center/tickets/${ticket.id}`} class="hp-horizon-ticket-row">
							<span class="hp-horizon-ticket-row__avatar"><img src={avatar} alt="" /></span>
							<span class="hp-horizon-ticket-row__copy">
								<strong>{shorten(ticket.title, 42)}</strong>
								<small>#{ticketReference(ticket.id)} · {ticket.createdAt ? timeAgo(data.locale, ticket.createdAt) : t('Time unknown')}</small>
							</span>
							<b class={['hp-horizon-ticket-status', ticket.open ? 'is-open' : 'is-closed']}>{ticket.open ? t('Open') : t('Closed')}</b>
						</a>
					{:else}
						<div class="hp-horizon-ticket-empty">
							<span>{@render icon('ticket')}</span>
							<div>
								<strong>{t('No tickets yet')}</strong>
								<p>{t('Create your first ticket as soon as you need personal help.')}</p>
							</div>
						</div>
					{/each}
				</div>

				<a class="hp-horizon-ticket-link" href="/help-center/tickets/create">{t('Create a ticket')} <span>→</span></a>
			</section>
		</div>

		<section class="hp-horizon-panel hp-horizon-faq">
			<header class="hp-horizon-panel__head hp-horizon-panel__head--compact">
				<div>
					<span class="hp-horizon-panel__icon">§</span>
					<div>
						<h2>{t('Rules')}</h2>
						<p>{t('Please follow these rules, so everyone can have a good time.')}</p>
					</div>
				</div>
				<a href="/help-center/rules">{t('Read the rules')}</a>
			</header>

			{#if rules.length}
				<div class="hp-horizon-faq__columns">
					{#each ruleColumns as column, columnIndex (columnIndex)}
						<div class="hp-horizon-faq__column">
							{#each column as { rule: category, order } (category.id)}
								<details
									class="hp-horizon-faq-item"
									id={category.key}
									style:--hp-faq-order={order}
									open={openRule === category.key}
									ontoggle={(event) => {
										if (event.currentTarget.open) openRule = category.key;
										else if (openRule === category.key) openRule = null;
									}}
								>
									<summary><strong>{category.name}</strong><span>⌄</span></summary>
									{#if category.description}<p>{category.description}</p>{/if}
									{#each category.rules as rule (rule.id)}
										<p><b>{rule.paragraph}</b> {rule.rule}</p>
									{/each}
								</details>
							{/each}
						</div>
					{/each}
				</div>
			{/if}
		</section>

		<section class="hp-horizon-cta">
			<span class="hp-horizon-cta__bell" aria-hidden="true">{@render icon('bell')}</span>
			<div>
				<h2>{t('Still not found what you need? Our team will help you.')}</h2>
				<p>{t('Create a ticket or contact our support directly.')}</p>
			</div>
			<div class="hp-horizon-cta__actions">
				<a class="hp-horizon-button hp-horizon-button--primary" href="/help-center/tickets/create">{@render icon('ticket')}<span>{t('Create a ticket')}</span></a>
				{#if data.site.discord}
					<a class="hp-horizon-button hp-horizon-button--secondary" href={data.site.discord} target="_blank" rel="noopener noreferrer">{@render icon('support')}<span>{t('Contact support')}</span></a>
				{/if}
			</div>
		</section>
	</div>
</section>
