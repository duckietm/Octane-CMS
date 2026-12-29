<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import type { Ads } from '#lib/ads.ts';
	import { adsGroup, ALL_COOKIES, CONSENT_COOKIE, CONSENT_DAYS, COOKIE_GROUPS, MANDATORY_ONLY, serializeConsent, type Consent, type GroupKey } from '#lib/consent.ts';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * The cookie banner on a first visit (show details / accept mandatory / accept all) and the "Privacy Preference
	 * Center": a tab per cookie group with its switch, its text and its cookies. The choice goes in one cookie the
	 * server reads (to load Google Fonts only when "functional" is on) and in `window.octaneConsent` + an
	 * `octane:consent` event for scripts a hotel adds. The footer's "Cookie settings" opens the window again
	 * (`octane:cookie-settings` event).
	 */
	let { consent, hotel, ads = null }: { consent: Consent | null; hotel: string; ads?: Ads | null } = $props();
	const t = useTranslator();
	const tr = (text: string) => t()(text, { hotel });

	const groups = $derived(ads ? COOKIE_GROUPS.map((each) => (each.key === 'targeting' ? adsGroup(ads.personalized) : each)) : COOKIE_GROUPS);

	let saved = $state<Consent | null>(null);
	const current = $derived(saved ?? consent);
	let dialog = $state<HTMLDialogElement>();
	let tab = $state<'privacy' | GroupKey>('privacy');
	let choice = $state<Consent>({ ...MANDATORY_ONLY });
	let details = $state(false);
	const group = $derived(groups.find((each) => each.key === tab) ?? null);

	const announce = (value: Consent) => {
		(window as unknown as { octaneConsent?: Consent }).octaneConsent = value;
		window.dispatchEvent(new CustomEvent('octane:consent', { detail: value }));
	};

	const save = async (value: Consent) => {
		const secure = location.protocol === 'https:' ? '; Secure' : '';
		document.cookie = `${CONSENT_COOKIE}=${serializeConsent(value)}; Path=/; Max-Age=${CONSENT_DAYS * 86_400}; SameSite=Lax${secure}`;
		saved = { ...value };
		dialog?.close();
		announce(value);
		await invalidateAll();
	};

	const open = () => {
		choice = { ...(current ?? MANDATORY_ONLY) };
		tab = 'privacy';
		details = false;
		dialog?.showModal();
	};

	onMount(() => {
		if (consent) announce(consent);
		window.addEventListener('octane:cookie-settings', open);
		return () => window.removeEventListener('octane:cookie-settings', open);
	});
</script>

{#if !current}
	<section class="occ-banner" aria-label={tr('Cookie settings')}>
		<p>
			{tr(':hotel uses cookies to keep you logged in and remember your settings. Optional cookies are only used with your permission. Choose "Accept all", "Accept mandatory" or look at the details.')}
			<button type="button" class="occ-link" onclick={open}>{tr('Personal data policy')}</button>
		</p>
		<div class="occ-banner-buttons">
			<button type="button" class="occ-btn occ-btn-plain" onclick={open}>{tr('Show details')}</button>
			<button type="button" class="occ-btn" onclick={() => save(MANDATORY_ONLY)}>{tr('Accept mandatory')}</button>
			<button type="button" class="occ-btn occ-btn-main" onclick={() => save(ALL_COOKIES)}>{tr('Accept all')}</button>
		</div>
	</section>
{/if}

<dialog bind:this={dialog} class="occ-dialog" aria-labelledby="occ-title" onclick={(event) => event.target === dialog && dialog?.close()}>
	<div class="occ-box">
		<header class="occ-head">
			<h2 id="occ-title">{tr('Privacy Preference Center')}</h2>
			<button type="button" class="occ-close" onclick={() => dialog?.close()} aria-label={tr('Close')}>&times;</button>
		</header>

		<div class="occ-body">
			<div class="occ-tabs" role="tablist" aria-orientation="vertical" aria-label={tr('Cookie categories')}>
				<button type="button" role="tab" aria-selected={tab === 'privacy'} onclick={() => ((tab = 'privacy'), (details = false))}>{tr('Your Privacy')}</button>
				{#each groups as each (each.key)}
					<button type="button" role="tab" aria-selected={tab === each.key} onclick={() => ((tab = each.key), (details = false))}>{tr(each.title)}</button>
				{/each}
			</div>

			<div class="occ-panel" role="tabpanel">
				{#if !group}
					<h3>{tr('Your Privacy')}</h3>
					<p>{tr('When you visit a website, it may store or read information in your browser, mostly as cookies. This can be about you, your settings or your device, and is mostly used to make the site work as you expect. It does not usually identify you directly. You can choose not to allow some types of cookies: click the headings to read more and change the settings. Blocking some types may change how the site works for you.')}</p>
				{:else}
					<div class="occ-panel-head">
						<h3>{tr(group.title)}</h3>
						{#if group.key === 'necessary'}
							<span class="occ-always">{tr('Always active')}</span>
						{:else}
							{const key = $derived(group.key)}
							<label class="occ-switch">
								<input type="checkbox" role="switch" bind:checked={choice[key]} aria-label={tr(group.title)} />
								<span></span>
							</label>
						{/if}
					</div>
					<p>{tr(group.text)}</p>
					<button type="button" class="occ-link" aria-expanded={details} onclick={() => (details = !details)}>{tr('Cookie details')}</button>
					{#if details}
						{#if group.cookies.length}
							<ul class="occ-cookies">
								{#each group.cookies as cookie (cookie.name)}
									<li><b>{cookie.name}</b><span>{tr(cookie.purpose)}</span><small>{tr(cookie.lifetime)}</small></li>
								{/each}
							</ul>
						{:else}
							<p class="occ-none">{tr('No cookies in this group.')}</p>
						{/if}
					{/if}
				{/if}
			</div>
		</div>

		<footer class="occ-foot">
			<button type="button" class="occ-btn occ-btn-main" onclick={() => save(choice)}>{tr('Confirm my choices')}</button>
			<button type="button" class="occ-btn" onclick={() => save(ALL_COOKIES)}>{tr('Allow all')}</button>
		</footer>
	</div>
</dialog>

<style>
	.occ-banner {
		position: fixed;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 70;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 12px 28px;
		padding: 16px 20px;
		background: #fff;
		color: #29404f;
		font-size: 14px;
		line-height: 1.5;
		box-shadow: 0 -4px 20px rgb(0 0 0 / 0.25);
	}

	.occ-banner p {
		flex: 1 1 420px;
		max-width: 760px;
		margin: 0;
	}

	.occ-banner-buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.occ-btn {
		min-height: 40px;
		padding: 0 16px;
		border: 2px solid #1e8ad6;
		border-radius: 4px;
		background: #fff;
		color: #1767a0;
		font-weight: 700;
		font-size: 13px;
		text-transform: uppercase;
		cursor: pointer;
	}

	.occ-btn:hover {
		background: #eef6fc;
	}

	.occ-btn-main {
		border-color: #2f9e3c;
		background: #2f9e3c;
		color: #fff;
	}

	.occ-btn-main:hover {
		background: #38b347;
	}

	.occ-btn-plain {
		border-color: transparent;
		text-decoration: underline;
	}

	.occ-link {
		padding: 0;
		border: 0;
		background: none;
		color: #1767a0;
		font: inherit;
		font-weight: 700;
		text-decoration: underline;
		cursor: pointer;
	}

	.occ-dialog {
		width: min(860px, calc(100vw - 24px));
		max-height: min(640px, calc(100vh - 24px));
		margin: auto;
		padding: 0;
		border: 0;
		border-radius: 6px;
		background: #fff;
		color: #29404f;
		font-size: 14px;
		line-height: 1.55;
	}

	.occ-dialog::backdrop {
		background: rgb(3 20 36 / 0.6);
	}

	.occ-box {
		display: flex;
		flex-direction: column;
		max-height: inherit;
	}

	.occ-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 20px;
		border-bottom: 1px solid #e1e8ee;
	}

	.occ-head h2 {
		margin: 0;
		font-size: 20px;
		font-weight: 700;
		color: #0b2c40;
	}

	.occ-close {
		border: 0;
		background: none;
		font-size: 28px;
		line-height: 1;
		color: #5a6f80;
		cursor: pointer;
	}

	.occ-body {
		display: grid;
		grid-template-columns: 240px minmax(0, 1fr);
		min-height: 0;
		overflow: hidden;
	}

	.occ-tabs {
		display: flex;
		flex-direction: column;
		border-right: 1px solid #e1e8ee;
		background: #f4f7fa;
		overflow-y: auto;
	}

	.occ-tabs button {
		padding: 14px 18px;
		border: 0;
		border-left: 4px solid transparent;
		border-bottom: 1px solid #e1e8ee;
		background: none;
		color: #29404f;
		font: inherit;
		font-weight: 700;
		text-align: left;
		cursor: pointer;
	}

	.occ-tabs button[aria-selected='true'] {
		border-left-color: #1e8ad6;
		background: #fff;
		color: #0b2c40;
	}

	.occ-panel {
		padding: 18px 22px;
		overflow-y: auto;
	}

	.occ-panel h3 {
		margin: 0 0 10px;
		font-size: 17px;
		font-weight: 700;
		color: #0b2c40;
	}

	.occ-panel p {
		margin: 0 0 12px;
	}

	.occ-panel-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.occ-always {
		color: #2f9e3c;
		font-weight: 700;
	}

	.occ-switch {
		position: relative;
		flex: none;
		width: 46px;
		height: 26px;
		cursor: pointer;
	}

	.occ-switch input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	.occ-switch span {
		position: absolute;
		inset: 0;
		border-radius: 13px;
		background: #b7c4cf;
		transition: background-color 0.15s;
		pointer-events: none;
	}

	.occ-switch span::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: #fff;
		transition: transform 0.15s;
	}

	.occ-switch input:checked + span {
		background: #2f9e3c;
	}

	.occ-switch input:checked + span::after {
		transform: translateX(20px);
	}

	.occ-switch input:focus-visible + span {
		outline: 2px solid #1e8ad6;
		outline-offset: 2px;
	}

	.occ-cookies {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: 10px 0 0;
		padding: 0;
		list-style: none;
	}

	.occ-cookies li {
		display: flex;
		flex-direction: column;
		padding: 8px 10px;
		border-radius: 4px;
		background: #f4f7fa;
	}

	.occ-cookies small,
	.occ-none {
		color: #5a6f80;
	}

	.occ-foot {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding: 14px 20px;
		border-top: 1px solid #e1e8ee;
	}

	@media (max-width: 640px) {
		.occ-body {
			grid-template-columns: minmax(0, 1fr);
			overflow-y: auto;
		}

		.occ-tabs {
			border-right: 0;
			overflow: visible;
		}

		.occ-panel {
			overflow: visible;
		}

		.occ-banner-buttons {
			width: 100%;
		}

		.occ-banner-buttons .occ-btn {
			flex: 1 1 auto;
		}
	}
</style>
