<script lang="ts">
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { MaintenanceData, MaintenanceForm } from '#lib/theme.ts';

	/**
	 * Full screen, without the site frame (the route sits outside the themed layout). Staff and beta testers log in
	 * here (?/login, with an optional beta code); a logged-in player without access can enter a beta code (?/redeem).
	 */
	let { data, form = null }: { data: MaintenanceData; form?: MaintenanceForm } = $props();
	const t = useTranslator();
	const loginError = $derived(form && 'loginError' in form ? form.loginError : null);
	const betaError = $derived(form && 'betaError' in form ? form.betaError : null);
	const hasCaptcha = $derived(!!(data.captcha.turnstile || data.captcha.recaptcha));
	const field = 'w-full rounded border-0 bg-[#111827] px-3 py-2 text-gray-100 placeholder:text-gray-500 focus:ring-2 focus:ring-[var(--atom-accent,#eeb425)]';
</script>

<svelte:head><title>{data.site.hotelName} - {t()('Maintenance')}</title></svelte:head>

<div class="flex min-h-screen bg-[#1f2937]">
	<div class="relative hidden h-screen w-96 flex-col items-center gap-10 bg-[#111827] px-6 py-10 lg:flex">
		{#if data.site.logo}<img src={data.site.logo} alt="" />{/if}
		<div class="relative z-10 flex w-full flex-col gap-2">
			{#each data.tasks as task (task.id)}
				<div class="relative h-[80px] w-full overflow-hidden bg-[#233143] py-2 pr-2 text-gray-100">
					<div class="flex h-full w-full items-center gap-x-6">
						<img class="drop-shadow-thin -mb-8" src={`${data.site.avatarImager}${task.look ?? ''}&direction=3&head_direction=3&gesture=sml&action=wav&frame=0`} alt="" />
						<div class="flex h-full w-2/3 items-center break-words">{task.task}</div>
					</div>
					<div class="absolute right-2 bottom-2 flex w-full justify-between">
						<small class="pl-24">{t()('By: :user', { user: task.username ?? '' })}</small>
						<small class={task.completed ? 'text-green-400' : 'text-yellow-400'}>{task.completed ? '✔' : '…'}</small>
					</div>
				</div>
			{/each}
		</div>
		<img class="absolute right-0 bottom-0 z-0" src="/assets/images/maintenance/fireman.png" alt="" />
	</div>

	<div class="relative z-10 flex h-screen flex-col justify-center px-4 text-gray-100 lg:px-14">
		<h1 class="text-4xl font-bold uppercase lg:text-5xl">{t()('Maintenance break!')}</h1>
		<p class="mt-4 max-w-[600px] whitespace-pre-line text-lg lg:text-xl">{data.message}</p>
		{#if !data.user}
			<form method="POST" action="?/login" {@attach enhance()} class="mt-8 flex w-full max-w-[420px] flex-col gap-3">
				<h2 class="text-lg font-semibold">{data.betaAccess ? t()('Staff and beta tester login') : t()('Staff login')}</h2>
				<input class={field} name="username" autocomplete="username" placeholder={t()('Username')} value={form && 'username' in form ? form.username : ''} required />
				<input class={field} name="password" type="password" autocomplete="current-password" placeholder={t()('Password')} required />
				{#if data.betaAccess}
					<input class={field} name="beta_code" autocomplete="off" placeholder={t()('Beta code (only the first time)')} />
				{/if}
				{#if hasCaptcha}<Captcha config={data.captcha} locale={data.locale} />{/if}
				{#if loginError}<p class="text-sm text-red-400" role="alert">{loginError}</p>{/if}
				<button class="w-fit rounded bg-[var(--atom-accent,#eeb425)] px-6 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Log in')}</button>
			</form>
		{:else}
			{#if data.betaAccess}
				<form method="POST" action="?/redeem" {@attach enhance()} class="mt-8 flex w-full max-w-[420px] flex-col gap-3">
					<h2 class="text-lg font-semibold">{t()('Got a beta code?')}</h2>
					<p class="text-sm text-gray-300">{t()('Your account has no access during maintenance yet. Enter your beta code to get in.')}</p>
					<input class={field} name="beta_code" autocomplete="off" placeholder={t()('Beta code')} required />
					{#if betaError}<p class="text-sm text-red-400" role="alert">{betaError}</p>{/if}
					<button class="w-fit rounded bg-[var(--atom-accent,#eeb425)] px-6 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Use beta code')}</button>
				</form>
			{/if}
			<form method="POST" action="/logout" class="mt-4"><button class="text-sm text-gray-400 underline hover:text-gray-200">{t()('Log out')}</button></form>
		{/if}
	</div>
</div>
