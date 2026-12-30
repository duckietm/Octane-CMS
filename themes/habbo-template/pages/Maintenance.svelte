<script lang="ts">
	// This route has no site frame, so the theme's fonts are loaded here (the frame loads them for every other page).
	import '@fontsource/ubuntu/400.css';
	import '@fontsource/ubuntu/700.css';
	import '@fontsource/ubuntu-condensed/400.css';
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MaintenanceData, MaintenanceForm } from '#lib/theme.ts';

	/**
	 * Full screen, without the site frame (the route sits outside the themed layout): the hotel's top bar with its
	 * logo, the message in a hotel box with the login for staff and beta testers (a beta code can be claimed on the way
	 * in, or by a logged-in player), and what the staff are working on.
	 */
	let { data, form = null }: { data: MaintenanceData; form?: MaintenanceForm } = $props();
	const t = useTranslator();
	const loginError = $derived(form && 'loginError' in form ? form.loginError : null);
	const betaError = $derived(form && 'betaError' in form ? form.betaError : null);
	const hasCaptcha = $derived(!!(data.captcha.turnstile || data.captcha.recaptcha));
</script>

<svelte:head><title>{data.site.hotelName} - {t()('Maintenance')}</title></svelte:head>

<div class="hb hb-maint">
	<header class="hb-maint-top">
		<div class="hb-maint-wrap">
			{#if data.site.logo}
				<img src={data.site.logo} alt={data.site.hotelName} class="hb-maint-logo" />
			{:else}
				<span class="hb-logo-text hb-condensed">{data.site.hotelName}</span>
			{/if}
		</div>
	</header>

	<main class="hb-maint-main">
		<div class="hb-maint-wrap hb-maint-grid">
			<section class="hb-maint-box">
				<h1 class="hb-condensed">{t()('Maintenance break!')}</h1>
				<div class="hb-maint-body">
					<p class="hb-maint-message">{data.message}</p>
					{#if !data.user}
						<form method="POST" action="?/login" {@attach enhance()} class="hb-maint-form">
							<strong>{data.betaAccess ? t()('Staff and beta tester login') : t()('Staff login')}</strong>
							<input class="hb-input" name="username" autocomplete="username" placeholder={t()('Username')} value={form && 'username' in form ? form.username : ''} required />
							<input class="hb-input" name="password" type="password" autocomplete="current-password" placeholder={t()('Password')} required />
							{#if data.betaAccess}<input class="hb-input" name="beta_code" autocomplete="off" placeholder={t()('Beta code (only the first time)')} />{/if}
							{#if hasCaptcha}<Captcha config={data.captcha} locale={data.locale} />{/if}
							{#if loginError}<p class="hb-maint-error" role="alert">{loginError}</p>{/if}
							<button class="hb-btn hb-btn-green">{t()('Log in')}</button>
						</form>
					{:else}
						{#if data.betaAccess}
							<form method="POST" action="?/redeem" {@attach enhance()} class="hb-maint-form">
								<strong>{t()('Got a beta code?')}</strong>
								<p>{t()('Your account has no access during maintenance yet. Enter your beta code to get in.')}</p>
								<input class="hb-input" name="beta_code" autocomplete="off" placeholder={t()('Beta code')} required />
								{#if betaError}<p class="hb-maint-error" role="alert">{betaError}</p>{/if}
								<button class="hb-btn hb-btn-green">{t()('Use beta code')}</button>
							</form>
						{/if}
						<form method="POST" action="/logout"><button class="hb-btn">{t()('Log out')}</button></form>
					{/if}
				</div>
			</section>

			<aside class="hb-maint-side">
				{#if data.tasks.length > 0}
					<ul class="hb-maint-tasks">
						{#each data.tasks as task (task.id)}
							<li>
								<img class="hb-maint-avatar" src={`${data.site.avatarImager}${task.look ?? ''}&direction=3&head_direction=3&gesture=sml&action=wav&frame=0`} alt="" />
								<div class="min-w-0">
									<p class="hb-maint-task">{task.task}</p>
									<small>{t()('By: :user', { user: task.username ?? '' })}</small>
								</div>
								<span class={['hb-maint-state', task.completed && 'hb-maint-done']}>{task.completed ? '✔' : '…'}</span>
							</li>
						{/each}
					</ul>
				{/if}
				<img class="hb-maint-art" src="/assets/images/maintenance/fireman.png" alt="" />
			</aside>
		</div>
	</main>
</div>

<style>
	.hb-maint {
		background: linear-gradient(180deg, var(--hb-hero-from) 0, var(--hb-page-from) 320px, var(--hb-page-to) 100%);
		color: #e6f1fb;
		overflow-x: hidden;
	}

	.hb-maint-wrap {
		width: 100%;
		max-width: 1180px;
		margin: 0 auto;
		padding: 0 16px;
	}

	.hb-maint-top {
		background: var(--hb-top);
		box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
	}

	.hb-maint-top .hb-maint-wrap {
		display: flex;
		align-items: center;
		min-height: 72px;
		padding-top: 10px;
		padding-bottom: 10px;
	}

	.hb-maint-logo {
		max-height: 64px;
		max-width: min(340px, 100%);
		width: auto;
		filter: drop-shadow(0 2px 2px rgb(0 0 0 / 0.35));
	}

	.hb-maint-main {
		flex: 1;
		display: flex;
		align-items: center;
		padding: 40px 0 50px;
	}

	.hb-maint-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 24px;
		align-items: start;
	}

	.hb-maint-box {
		overflow: hidden;
		background: var(--hb-box);
		box-shadow: 0 3px 0 rgb(0 0 0 / 0.2);
	}

	.hb-maint-box h1 {
		padding: 12px 22px;
		background: var(--hb-box-head);
		font-size: 34px;
		line-height: 1.1;
		text-transform: uppercase;
		color: #fff;
	}

	.hb-maint-body {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 22px;
		padding: 20px 22px 24px;
	}

	.hb-maint-message {
		max-width: 600px;
		font-size: 18px;
		line-height: 1.5;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.hb-maint-side {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	.hb-maint-tasks {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.hb-maint-tasks li {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 80px;
		padding: 8px 14px 8px 0;
		overflow: hidden;
		background: rgb(0 0 0 / 0.22);
	}

	.hb-maint-avatar {
		flex: none;
		width: 64px;
		height: 110px;
		margin: -14px 0 -36px;
		object-fit: cover;
		object-position: top;
	}

	.hb-maint-tasks li > div {
		flex: 1;
	}

	.hb-maint-task {
		color: #fff;
		overflow-wrap: anywhere;
	}

	.hb-maint-tasks small {
		font-size: 12px;
		color: #9fc8ea;
	}

	.hb-maint-state {
		flex: none;
		font-weight: 700;
		color: #ffd54a;
	}

	.hb-maint-done {
		color: #7be08a;
	}

	.hb-maint-art {
		align-self: flex-end;
		max-width: 180px;
		image-rendering: pixelated;
	}

	@media (min-width: 1024px) {
		.hb-maint-grid {
			grid-template-columns: minmax(0, 1fr) 360px;
			gap: 32px;
		}

		.hb-maint-box h1 {
			font-size: 44px;
		}

		.hb-maint-message {
			font-size: 20px;
		}

		.hb-maint-art {
			max-width: 244px;
		}
	}

	@media (max-width: 640px) {
		.hb-maint-main {
			padding: 24px 0 32px;
		}

		.hb-maint-box h1 {
			padding: 10px 16px;
			font-size: 28px;
		}

		.hb-maint-body {
			padding: 16px;
		}

		.hb-maint-art {
			display: none;
		}
	}
	.hb-maint-form {
		display: flex;
		flex-direction: column;
		gap: 8px;
		max-width: 360px;
		margin-bottom: 12px;
	}

	.hb-maint-form p {
		margin: 0;
		font-size: 13px;
	}

	.hb-maint-error {
		color: #c0392b;
		font-weight: 700;
	}
</style>
