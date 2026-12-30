<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { applyAction, enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LayoutData } from '#lib/theme.ts';
	import type { Snippet } from 'svelte';
	import { draggable } from './draggable';
	import PasswordInput from './PasswordInput.svelte';
	import ArticleWindow from './ArticleWindow.svelte';
	import DayNightScene from './DayNightScene.svelte';
	import MomentPicker, { storedMoment } from './MomentPicker.svelte';
	import { getDayNightMomentSlot, type DayNightMoment } from '#lib/dayNight.ts';
	import { onMount } from 'svelte';
	import NewsWindow, { type NewsItem } from './NewsWindow.svelte';
	import T from './T.svelte';

	/**
	 * The Octane client's login screen (LoginView) as the site's front page: the day and night hotel view (or the classic
	 * reception pictures), the language window, the news, "What's your Habbo called?" and "First time here?". A dialog
	 * (register, forgot or reset password) is drawn over it by the page that has it.
	 */
	/** `news`: the page's own news (the front page has it at once); without it the window loads /api/news. */
	let { data, news, children }: { data: LayoutData; news?: NewsItem[]; children?: Snippet } = $props();

	const translate = useTranslator();
	const t = $derived(translate());

	/** The client's login languages with their flags; the site's other languages by name only. */
	const LANGUAGES: Record<string, { label: string; flag?: string }> = {
		it: { label: 'Italiano', flag: '/assets/images/flags/flag_icon_it.png' },
		en: { label: 'English', flag: '/assets/images/flags/flag_icon_en.png' },
		es: { label: 'Español', flag: '/assets/images/flags/flag_icon_es.png' },
		fr: { label: 'Français', flag: '/assets/images/flags/flag_icon_fr.png' },
		nl: { label: 'Nederlands', flag: '/assets/images/flags/flag_icon_nl.png' },
		de: { label: 'Deutsch', flag: '/assets/images/flags/flag_icon_de.png' },
		ar: { label: 'العربية', flag: '/assets/images/flags/flag_icon_ar.png' },
		tr: { label: 'Türkçe', flag: '/assets/images/flags/flag_icon_tr.png' },
		br: { label: 'Português' },
		da: { label: 'Dansk' },
		fi: { label: 'Suomi' },
		no: { label: 'Norsk' },
		se: { label: 'Svenska' }
	};
	const languages = $derived(data.locales.map((code: string) => ({ code, label: LANGUAGES[code]?.label ?? code.toUpperCase(), flag: LANGUAGES[code]?.flag })));
	const current = $derived(languages.find((language: { code: string; label: string; flag?: string }) => language.code === data.locale) ?? languages[0]);

	const changeLanguage = (code: string) => {
		const url = new URL(page.url.href);
		url.searchParams.set('lang', code);
		window.location.assign(`${url.pathname}${url.search}`);
	};

	// The pictures from the housekeeping's Theme settings; one left empty is the client's default reception picture
	// (images.url/reception/...) from the reception_images_path setting.
	const settings = $derived(data.themeSettings['simple-theme'] ?? {});
	const images = $derived({
		background: settings.background || `${data.site.receptionPath}background_gradient_apr25.png`,
		drape: settings.drape || `${data.site.receptionPath}drape.png`,
		left: settings.left || `${data.site.receptionPath}mute_reception_backdrop_left.png`,
		right: settings.right || `${data.site.receptionPath}background_right.png`
	});

	let missing = $state<string[]>([]);

	// The day and night hotel view (Theme settings: Day and night hotel view): the client's pictures, from the folder in
	// the theme's settings or the one the client uses. Without them, or when they do not load, the classic reception.
	const ownFolder = $derived(/^(https?:\/\/|\/)[^\s"'<>]+$/.test(settings.hotel_view_assets ?? '') ? settings.hotel_view_assets.replace(/\/+$/, '') : '');
	const dayNightAssets = $derived(settings.hotel_view === '0' ? '' : ownFolder || (data.hotelView?.assets ?? ''));
	let dayNightFailed = $state(false);
	const dayNight = $derived(dayNightAssets !== '' && !dayNightFailed);
	// The time of day the visitor picked (desktop), kept on this device; phones (and small windows) follow the clock and
	// see the whole hotel scaled into the window, as the client's phone view.
	let moment = $state<DayNightMoment | null>(null);
	let small = $state(false);
	onMount(() => {
		moment = storedMoment();
		const query = window.matchMedia('(max-width: 900px), (max-height: 640px)');
		const update = () => (small = query.matches);
		update();
		query.addEventListener('change', update);
		return () => query.removeEventListener('change', update);
	});
	/** The news article open in its window (Read more), also from /?article=<slug>. */
	let reading = $state<string | null>(page.url.searchParams.get('article'));

	const dragHint = $derived(t('Drag to move, double-click to reset'));

	// The login form posts to /login, another route: its answer is kept here (as Atom-Theme's LoginForm).
	let busy = $state(false);
	let failure = $state<{ loginError?: string; username?: string } | null>(null);
	let username = $state('');
	let captcha = $state<{ reset: () => void }>();
	// The housekeeping button: the next login goes to the housekeeping (a guest cannot open it, it shows "not found").
	let toHousekeeping = $state(page.url.searchParams.get('next') === '/housekeeping');
	const openHousekeeping = () => {
		toHousekeeping = true;
		document.getElementById(username ? 'login-password' : 'login-username')?.focus();
	};
	const info = $derived(
		toHousekeeping ? t('Log in to open the housekeeping.') : page.url.searchParams.has('reset') ? t('Your password has been successfully reset!') : null
	);
</script>

<div class={['octane-login-view', dayNight && 'is-daynight']} style:background={settings.background_colour || '#6eadc8'}>
	{#if dayNight}
		<DayNightScene
			assets={dayNightAssets}
			effects={data.hotelView?.effects ?? true}
			fitted={small}
			slot={!small && moment ? getDayNightMomentSlot(moment) : null}
			onfail={() => (dayNightFailed = true)}
		/>
		<!-- Above the X-Mas scene (Seasons), which lies over the bottom right corner of every page. -->
		{#if !small}<MomentPicker bind:moment raised={data.seasons.presents} />{/if}
	{/if}
	<!-- A picture the hotel does not have is left out (no broken image over the reception). With the day and night hotel
	     view only the drape stays, as in the client. -->
	{#each [['login-background', images.background], ['login-drape', images.drape], ['login-left', images.left], ['login-right', images.right]] as [layer, src] (layer)}
		{#if !missing.includes(src) && (!dayNight || layer === 'login-drape')}
			<img class={`${layer} login-layer login-layer-img`} {src} alt="" draggable="false" {@attach imageError(() => (missing = [...missing, src]))} />
		{/if}
	{/each}

	<NewsWindow items={news} {dragHint} />

	<div class="login-language-picker octane-card-shell" {@attach draggable('language')}>
		<div class="login-language-header octane-card-header-shell login-drag-handle" title={dragHint}>
			<label class="octane-card-title" for="login-language-select"><T text={t('Language')} /></label>
		</div>
		<div class="login-language-content octane-card-content-shell">
			<div class="login-language-select-wrap" style="position: relative;">
				{#if current?.flag}<img src={current.flag} alt="" draggable="false" />{/if}
				<button type="button" tabindex="-1" class="octane-select-trigger form-select" aria-hidden="true">
					<span class="octane-select-body">
						<span class="octane-select-value"><T text={current?.label ?? ''} /></span>
						<span aria-hidden="true" class="octane-select-sizer is-native">
							{#each languages as language (language.code)}<span data-label={language.label}></span>{/each}
						</span>
					</span>
				</button>
				<!-- The real control: the client's look above, the browser's own list to pick from. -->
				<select
					id="login-language-select"
					aria-label={t('Language selection')}
					value={current?.code}
					onchange={(event) => changeLanguage(event.currentTarget.value)}
					style="position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer;"
				>
					{#each languages as language (language.code)}<option value={language.code}>{language.label}</option>{/each}
				</select>
			</div>
		</div>
	</div>

	<div class="login-stack">
		<div class="octane-login-card octane-card-shell login-auth-card" {@attach draggable('auth')}>
			<div class="card-title octane-card-header-shell login-drag-handle" title={dragHint}>
				<span class="octane-card-title"><T text={t("What's your Habbo called?")} /></span>
			</div>
			<form
				class="card-body octane-card-content-shell"
				method="POST"
				action="/login"
				autocomplete="on"
				{@attach enhance(() => {
					busy = true;
					failure = null;
					return async ({ result }) => {
						busy = false;
						if (result.type === 'failure') {
							failure = (result.data as typeof failure) ?? { loginError: t('These credentials do not match our records.') };
							captcha?.reset();
						} else await applyAction(result);
					};
				})}
			>
				<div class="field">
					<label for="login-username"><T text={t('Name of your Habbo')} /></label>
					<input id="login-username" name="username" autocomplete="username" type="text" maxlength="32" bind:value={username} />
				</div>
				<div class="field">
					<label for="login-password"><T text={t('Password')} /></label>
					<PasswordInput id="login-password" name="password" autocomplete="current-password" />
				</div>
				{#if toHousekeeping}<input type="hidden" name="next" value="/housekeeping" />{/if}
				{#if data.captcha.turnstile || data.captcha.recaptcha}
					<div class="turnstile-slot"><Captcha bind:this={captcha} config={data.captcha} locale={data.locale} /></div>
				{/if}
				{#if failure?.loginError}<div class="error-line">{failure.loginError}</div>{/if}
				{#if info}<div class="info-line">{info}</div>{/if}
				<div class="submit-row">
					<button type="submit" class="ok-button" disabled={busy}><T text={busy ? t('Checking…') : t('Log in')} /></button>
				</div>
				<button type="button" class="forgot" onclick={() => goto('/forgot-password')}><T text={t('Forgotten your password?')} /></button>
				{#if !toHousekeeping}
					<div class="submit-row">
						<button type="button" class="ok-button back-button" style="min-height: 0; height: 22px; padding: 0 10px; font-size: 11px;" onclick={openHousekeeping}
							><T text={t('Housekeeping')} /></button
						>
					</div>
				{/if}
			</form>
		</div>

		<div class="octane-login-card octane-card-shell login-register-card" {@attach draggable('register')}>
			<div class="card-title octane-card-header-shell login-drag-handle" title={dragHint}>
				<span class="octane-card-title"><T text={t('First time here?')} /></span>
			</div>
			<div class="card-body octane-card-content-shell register-card-body">
				<span><T text={t("Don't have a Habbo yet?")} /></span>
				<button type="button" class="register-link" onclick={() => goto('/register')}><T text={t('You can create one here')} /></button>
			</div>
		</div>
	</div>

	{@render children?.()}

	{#if reading}<ArticleWindow slug={reading} imager={data.site.avatarImager} onclose={() => (reading = null)} />{/if}
</div>
