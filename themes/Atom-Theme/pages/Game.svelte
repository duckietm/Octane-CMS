<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { GameData } from '#lib/theme.ts';

	/**
	 * The game page: the client full screen with the button bar (home, reload, full screen, online players, client
	 * language, battle pass, pay a player). Rendered as plain HTML; the bar's behaviour comes from /octane/client-overlay.js,
	 * client-pay.js, client-battlepass.js, client-games.js and client-radio.js (served by the CMS itself, not the client's /assets), which read the data-*
	 * attributes below. On a phone the buttons fold into a tab at the left edge (client-overlay.css).
	 */
	let { data }: { data: GameData } = $props();
	const t = useTranslator();
	const languages = $derived(Object.entries(data.clientLanguages) as [string, { label: string; flag: string }][]);
	const current = $derived(data.clientLanguage ? data.clientLanguages[data.clientLanguage] : null);
	const button = 'cursor-pointer rounded border-[2px] border-[var(--atom-accent-dark,#cf9d15)] bg-[var(--atom-accent,#eeb425)] px-2 py-1 text-center text-sm text-white transition ease-in-out hover:bg-[var(--atom-accent-dark,#e3aa1e)]';
</script>

{#snippet chevron()}<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7l6 6 6-6" /></svg>{/snippet}

<svelte:head>
	<title>{data.site.hotelName} - Nitro</title>
	<meta name="robots" content="noindex, nofollow" />
	<link rel="stylesheet" href="/octane/client-overlay.css" />
	{#if data.payments}<link rel="stylesheet" href="/octane/client-pay.css" />{/if}
	<script src="/octane/client-overlay.js" defer></script>
	{#if data.payments}<script src="/octane/client-pay.js" defer></script>{/if}
	{#if data.battlePass || data.games}<link rel="stylesheet" href="/octane/client-battlepass.css" />{/if}
	{#if data.games}<script src="/octane/client-games.js" defer></script>{/if}
	{#if data.battlePass}<script src="/octane/client-battlepass.js" defer></script>{/if}
	{#if data.radio}<link rel="stylesheet" href="/octane/client-radio.css" /><script src="/octane/client-radio.js" defer></script>{/if}
	<script src="/octane/game.js" defer></script>
	<script src="/assets/js/atom.js" defer></script>
</svelte:head>

<div id="nitro-client" class="fixed inset-0 overflow-hidden">
	<div class="atom-client-bar absolute top-4 left-4 z-10 flex gap-x-2" data-client-bar>
		<button type="button" class="atom-client-bar__tab" data-client-bar-toggle aria-expanded="false" aria-controls="client-bar-items" aria-label={t()('Hotel menu')}>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M2 4.75A.75.75 0 0 1 2.75 4h14.5a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 4.75Zm0 5.25a.75.75 0 0 1 .75-.75h14.5a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 10Zm0 5.25a.75.75 0 0 1 .75-.75h14.5a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1-.75-.75Z" clip-rule="evenodd" /></svg>
		</button>

		<div class="atom-client-bar__items" id="client-bar-items" data-client-bar-items>
			<a href="/user/me" class={button} aria-label={t()('Home')}>
				<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" /></svg>
			</a>
			<button type="button" class={button} data-game-reload aria-label={t()('Reload client')}>
				<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clip-rule="evenodd" /></svg>
			</button>
			<button type="button" class={button} data-game-fullscreen aria-label={t()('Fullscreen')}>
				<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M3 4a1 1 0 011-1h4a1 1 0 010 2H6.414l2.293 2.293a1 1 0 01-1.414 1.414L5 6.414V8a1 1 0 01-2 0V4zm9 1a1 1 0 110-2h4a1 1 0 011 1v4a1 1 0 11-2 0V6.414l-2.293 2.293a1 1 0 11-1.414-1.414L13.586 5H12zm-9 7a1 1 0 112 0v1.586l2.293-2.293a1 1 0 011.414 1.414L6.414 15H8a1 1 0 110 2H4a1 1 0 01-1-1v-4zm13-1a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 110-2h1.586l-2.293-2.293a1 1 0 011.414-1.414L15 13.586V12a1 1 0 011-1z" clip-rule="evenodd" /></svg>
			</button>

			<div class="atom-client-overlay" data-client-online-users data-count-url="/api/online-count" data-users-url="/api/online-users" data-avatar-url={data.site.avatarImager} data-profile-url="/home/__USERNAME__" data-text-heading={t()(':count online')} data-text-partial={t()('Showing :shown of :count players.')} data-text-loading={t()('Loading...')} data-text-empty={t()('Nobody is online right now.')} data-text-error={t()('The online players could not be loaded.')}>
				<button type="button" class="atom-client-overlay__toggle" data-overlay-toggle aria-expanded="false" aria-controls="client-online-users-panel">
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M7.5 6a4.5 4.5 0 119 0 4.5 4.5 0 01-9 0zM3.751 20.105a8.25 8.25 0 0116.498 0 .75.75 0 01-.437.695A18.683 18.683 0 0112 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 01-.437-.695z" clip-rule="evenodd" /></svg>
					<span id="online-count" data-online-count></span>
					<span class="atom-client-overlay__sr-only">{t()('Online players')}</span>
					<svg class="atom-client-overlay__chevron" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" /></svg>
				</button>
				<div id="client-online-users-panel" class="atom-client-overlay__panel" data-overlay-panel role="region" aria-labelledby="client-online-users-heading" hidden>
					<p id="client-online-users-heading" class="atom-client-overlay__heading" data-online-heading>{t()('Online players')}</p>
					<button type="button" class="atom-client-overlay__x" data-overlay-close aria-label={t()('Close')}>&times;</button>
					<ul class="atom-client-overlay__list" data-online-list></ul>
					<p class="atom-client-overlay__status" data-online-status aria-live="polite"></p>
				</div>
			</div>

			{#if languages.length > 0}
				<div class="atom-client-overlay" data-client-language>
					<button type="button" class="atom-client-overlay__toggle" data-overlay-toggle aria-expanded="false" aria-controls="client-language-panel">
						{#if current?.flag}
							<img class="atom-client-overlay__flag" src={current.flag} alt="" draggable="false" />
						{:else}
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" /></svg>
						{/if}
						<span class="atom-client-overlay__sr-only">{t()('Client language')}{current ? `: ${current.label}` : ''}</span>
						<svg class="atom-client-overlay__chevron" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" /></svg>
					</button>
					<div id="client-language-panel" class="atom-client-overlay__panel atom-client-overlay__panel--narrow" data-overlay-panel role="region" aria-labelledby="client-language-heading" hidden>
						<p id="client-language-heading" class="atom-client-overlay__heading">{t()('Client language')}</p>
						<button type="button" class="atom-client-overlay__x" data-overlay-close aria-label={t()('Close')}>&times;</button>
						<ul class="atom-client-overlay__list">
							{#each languages as [code, language] (code)}
								<li>
									<a class="atom-client-overlay__item" target="_top" href={`/game/nitro?lang=${code}`} hreflang={code} aria-current={code === data.clientLanguage ? 'true' : undefined}>
										{#if language.flag}<img class="atom-client-overlay__flag" src={language.flag} alt="" draggable="false" />{/if}
										<span lang={code} dir={code === 'ar' ? 'rtl' : undefined}>{language.label}</span>
										{#if code === data.clientLanguage}<span class="atom-client-overlay__check" aria-hidden="true">&#10003;</span>{/if}
									</a>
								</li>
							{/each}
						</ul>
					</div>
				</div>
			{/if}

			{#if data.battlePass}
				<div class="atom-client-overlay" data-client-battlepass data-src="/game/battle-pass">
					<button type="button" class="atom-client-overlay__toggle atom-client-bp__toggle" data-bp-open aria-haspopup="dialog" aria-expanded="false" aria-controls="client-bp-window" title={t()('Battle pass')}>
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM14 7v2M14 11v2M14 15v2" /></svg>
						<span class="atom-client-overlay__sr-only">{t()('Battle pass')}</span>
						<span class="atom-client-bp__dot" data-bp-dot hidden={data.battlePass.ready === 0}>{data.battlePass.ready}</span>
					</button>
					<div id="client-bp-window" class="atom-client-bp" data-bp-window hidden>
						<div class="atom-client-bp__card" role="dialog" aria-modal="true" aria-label={t()('Battle pass')} data-bp-card>
							<div class="atom-client-bp__head">
								<h2 class="atom-client-bp__title">🎟️ {t()('Battle pass')}</h2>
								<a class="atom-client-bp__link" href="/battle-pass" target="_blank" rel="noopener" title={t()('Open in a new tab')} aria-label={t()('Open in a new tab')}>&#8599;</a>
								<button type="button" class="atom-client-bp__x" data-bp-close aria-label={t()('Close')}>&times;</button>
							</div>
							<iframe class="atom-client-bp__frame" title={t()('Battle pass')} data-bp-frame></iframe>
						</div>
					</div>
				</div>
			{/if}

			{#if data.games}
				<div class="atom-client-overlay" data-client-games data-src="/game/games">
					<button type="button" class="atom-client-overlay__toggle" data-games-open aria-haspopup="dialog" aria-expanded="false" aria-controls="client-games-window" title={t()('Games')}>
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10a5 5 0 0 1 4.9 4l.9 4.6a2.5 2.5 0 0 1-4.4 2L16 15H8l-2.4 2.6a2.5 2.5 0 0 1-4.4-2L2.1 11A5 5 0 0 1 7 7zM7 10v3M5.5 11.5h3M16 10.5h.01M18 12.5h.01" /></svg>
						<span class="atom-client-overlay__sr-only">{t()('Games')}</span>
					</button>
					<div id="client-games-window" class="atom-client-bp" data-games-window hidden>
						<div class="atom-client-bp__card" role="dialog" aria-modal="true" aria-label={t()('Games')} data-games-card>
							<div class="atom-client-bp__head">
								<h2 class="atom-client-bp__title">🎮 {t()('Games')}</h2>
								<a class="atom-client-bp__link" href="/games" target="_blank" rel="noopener" title={t()('Open in a new tab')} aria-label={t()('Open in a new tab')}>&#8599;</a>
								<button type="button" class="atom-client-bp__x" data-games-close aria-label={t()('Close')}>&times;</button>
							</div>
							<iframe class="atom-client-bp__frame" title={t()('Games')} data-games-frame></iframe>
						</div>
					</div>
				</div>
			{/if}

			{#if data.radio}
				<div class="atom-client-overlay">
					<button type="button" class="atom-client-overlay__toggle" data-radio-toggle aria-expanded="false" aria-controls="client-radio" title={t()('Radio')}>
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h18v11H3zM6 9l11-6M7 13h5M7 16h5" /><circle cx="16.5" cy="14.5" r="2.5" /></svg>
						<span class="atom-client-overlay__sr-only">{t()('Radio')}</span>
					</button>
				</div>
			{/if}

			{#if data.payments}
				<div class="atom-client-overlay" data-client-pay data-balances-url="/game/payments/balances" data-pay-url="/game/payments" data-search-url="/api/users/search" data-avatar-url={data.site.avatarImager} data-csrf="" data-own-username={data.user?.username ?? ''} data-text-searching={t()('Searching...')} data-text-no-results={t()('No players found.')} data-text-search-error={t()('The players could not be searched.')} data-text-loading={t()('Loading...')} data-text-balances-error={t()('Your balances could not be loaded.')} data-text-you-have={t()('You have :amount')} data-text-pick-player={t()('Choose the player you want to pay.')} data-text-pick-currency={t()('Choose a currency.')} data-text-enter-amount={t()('Enter an amount from :min to :max.')} data-text-not-enough={t()('You do not have enough :currency.')} data-text-over-daily={t()('You can still send :left :currency today.')} data-text-confirm={t()('Pay :amount :currency to :name?')} data-text-sending={t()('Sending payment...')} data-text-failed={t()('The payment could not be sent. Please try again.')} data-text-expired={t()('Your session has expired. Reload the page and try again.')}>
					<button type="button" class="atom-client-overlay__toggle" data-pay-open aria-haspopup="dialog" aria-expanded="false" aria-controls="client-pay-window" title={t()('Pay a player')}>
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M14.8 9a2.5 2 0 00-2.8-1.5c-1.6 0-2.8.8-2.8 2s1.2 1.7 2.8 2 2.8.8 2.8 2-1.2 2-2.8 2a2.5 2 0 01-2.8-1.5M12 6v1.5M12 16.5V18" /></svg>
						<span class="atom-client-overlay__sr-only">{t()('Pay a player')}</span>
					</button>
					<div id="client-pay-window" class="atom-client-pay" data-pay-window hidden>
						<div class="atom-client-pay__card" role="dialog" aria-modal="true" aria-labelledby="client-pay-title" data-pay-card>
							<div class="atom-client-pay__head">
								<h2 id="client-pay-title" class="atom-client-pay__title">{t()('Pay')}</h2>
								<button type="button" class="atom-client-pay__x" data-pay-close aria-label={t()('Close')}>&times;</button>
							</div>
							<form class="atom-client-pay__body" data-pay-form novalidate>
								<div class="atom-client-pay__field">
									<label class="atom-client-pay__label" for="client-pay-search">{t()('Pay to')}</label>
									<div class="atom-client-pay__search" data-pay-search-box>
										<input id="client-pay-search" class="atom-client-pay__input" type="text" maxlength="50" autocomplete="off" autocapitalize="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="client-pay-results" placeholder={t()('Search for a player')} data-pay-search />
										<ul id="client-pay-results" class="atom-client-pay__results" role="listbox" aria-label={t()('Players')} data-pay-results hidden></ul>
										<p class="atom-client-pay__hint" data-pay-search-status aria-live="polite"></p>
									</div>
									<div class="atom-client-pay__picked" data-pay-picked hidden>
										<span class="atom-client-overlay__avatar" data-pay-picked-avatar></span>
										<span class="atom-client-overlay__name" data-pay-picked-name></span>
										<button type="button" class="atom-client-pay__small" data-pay-change>{t()('Change')}</button>
									</div>
								</div>
								<fieldset class="atom-client-pay__field">
									<legend class="atom-client-pay__label">{t()('Currency')}</legend>
									<div class="atom-client-pay__currencies" data-pay-currencies></div>
								</fieldset>
								<div class="atom-client-pay__field">
									<label class="atom-client-pay__label" for="client-pay-amount">{t()('Amount')}</label>
									<div class="atom-client-pay__amount">
										<input id="client-pay-amount" class="atom-client-pay__input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="10" autocomplete="off" placeholder="0" data-pay-amount />
										<button type="button" class="atom-client-pay__small" data-pay-max>{t()('Max')}</button>
									</div>
								</div>
								<div class="atom-client-pay__confirm" data-pay-confirm hidden>
									<p class="atom-client-pay__confirm-text" data-pay-confirm-text></p>
									<div class="atom-client-pay__actions">
										<button type="button" class="atom-client-pay__button" data-pay-back>{t()('Back')}</button>
										<button type="button" class="atom-client-pay__button atom-client-pay__button--primary" data-pay-send>{t()('Yes, pay')}</button>
									</div>
								</div>
								<p class="atom-client-pay__status" data-pay-status role="status" aria-live="polite"></p>
								<div class="atom-client-pay__actions" data-pay-actions>
									<button type="button" class="atom-client-pay__button" data-pay-close>{t()('Close')}</button>
									<button type="submit" class="atom-client-pay__button atom-client-pay__button--primary" data-pay-submit>{t()('Pay')}</button>
								</div>
							</form>
						</div>
					</div>
				</div>
			{/if}
		</div>
	</div>

	{#if data.radio}
		<!-- The hotel's radio (ported from the Octane client): client-radio.js plays the stations of the list below. -->
		<section id="client-radio" class="atom-client-radio" data-client-radio data-autostart={data.radio.autostart ? '1' : '0'} data-text-play={t()('Play the radio')} data-text-stop={t()('Stop the radio')} aria-label={t()('Radio')} hidden>
			<header class="atom-client-radio__head" data-radio-drag>
				<span class="atom-client-radio__title">{t()('Radio')}</span>
				<span class="atom-client-radio__eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
				<button type="button" class="atom-client-radio__small" data-radio-fold aria-expanded="true" aria-label={t()('Open or fold the radio')}>{@render chevron()}</button>
				<button type="button" class="atom-client-radio__small" data-radio-close title={t()('Stop and close the radio')} aria-label={t()('Stop and close the radio')}>&times;</button>
			</header>
			<div class="atom-client-radio__body" data-radio-body>
				<div class="atom-client-radio__now">
					<button type="button" class="atom-client-radio__play" data-radio-play aria-label={t()('Play the radio')}>
						<svg class="is-play" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6 3.5v13l11-6.5z" /></svg>
						<svg class="is-stop" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 5h10v10H5z" /></svg>
					</button>
					<div class="atom-client-radio__what">
						<strong data-radio-name>{data.radio.stations[0].name}</strong>
						<span><b data-radio-live hidden>{t()('Live')}</b> <span data-radio-genre>{data.radio.stations[0].genre ?? ''}</span></span>
					</div>
					{#if data.radio.stations.length > 1}<button type="button" class="atom-client-radio__small atom-client-radio__pick" data-radio-pick aria-expanded="false" aria-controls="client-radio-stations" title={t()('Stations')} aria-label={t()('Stations')}>{@render chevron()}</button>{/if}
				</div>
				<button type="button" class="atom-client-radio__onair" data-radio-live-now hidden><b>{t()('Live')}</b><span class="atom-client-radio__what"><strong></strong><span></span></span><em>{t()('Listen live')}</em></button>
				<label class="atom-client-radio__volume" data-radio-volume-row>
					<span aria-hidden="true">🔊</span>
					<input type="range" min="0" max="100" value="5" data-radio-volume aria-label={t()('Volume')} />
				</label>
				<p class="atom-client-radio__problem" data-radio-problem role="status" data-text-failed={t()('This station can not be played right now.')} data-text-click={t()('Click anywhere to start the music')} data-text-mute={t()('The music comes in, but this device plays no sound. Check your speakers or headphones.')} data-text-loading={t()('The station is loading...')} hidden></p>
				<ul class="atom-client-radio__stations" id="client-radio-stations" data-radio-stations hidden>
					{#each data.radio.stations as station (station.id)}
						<li hidden={!station.on}>
							<button type="button" data-radio-station={station.id} data-kind={station.kind} data-url={station.url} data-name={station.name} data-genre={station.genre ?? ''}>
								{#if station.logo}<img src={station.logo} alt="" loading="lazy" />{:else}<span class="atom-client-radio__nologo" aria-hidden="true">♪</span>{/if}
								<span class="atom-client-radio__what"><strong>{station.name}</strong>{#if station.genre}<span>{station.genre}</span>{/if}</span>
								<span class="atom-client-radio__eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
							</button>
						</li>
					{/each}
				</ul>
			</div>
		</section>
	{/if}

	<iframe id="nitro" title="Nitro" src={data.nitroUrl} class="absolute top-0 left-0 m-0 h-full w-full overflow-hidden border-none p-0" allow="fullscreen; clipboard-write"></iframe>

	<div id="disconnected" class="hidden h-screen w-full">
		<div class="absolute h-full w-full bg-black/50"></div>
		<div class="relative flex h-full w-full flex-col items-center justify-center gap-4">
			<h2 class="text-2xl text-white">{t()('Whoops! It seems like you have been disconnected...')}</h2>
			<div class="flex gap-x-4">
				<button type="button" class="rounded border-2 border-[var(--atom-accent-dark,#cf9d15)] bg-[var(--atom-accent,#eeb425)] px-4 py-2 text-white transition ease-in-out hover:bg-[var(--atom-accent-dark,#e3aa1e)]" data-game-reload>{t()('Reload client')}</button>
				<a href="/user/me" class="rounded bg-green-600 px-4 py-2 font-semibold text-white hover:bg-green-700">{t()('Back to website')}</a>
			</div>
		</div>
	</div>
</div>
