<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import PasswordMatch from '#theme/components/form/PasswordMatch.svelte';
	import PasswordRules from '#theme/components/form/PasswordRules.svelte';
	import SocialButtons from '#theme/components/SocialButtons.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { NameCheck } from '#lib/nameCheck.svelte.ts';
	import { newPasswordError } from '#lib/passwordStrength.ts';
	import type { RegisterData, RegisterForm } from '#lib/theme.ts';

	let { data, form }: { data: RegisterData; form: RegisterForm } = $props();
	const t = useTranslator();
	const sent = $derived(form && 'sent' in form && form.sent ? form.message : null);
	const errors = $derived(form?.errors ?? {});
	let gender = $state<'M' | 'F'>('M');
	let look = $state('');
	let busy = $state(false);
	let captcha = $state<{ reset: () => void }>();
	let username = $state('');
	// Whether the name is free, asked while it is typed.
	const nameCheck = new NameCheck();
	let password = $state('');
	let repeat = $state('');
	// A password the server would refuse is not sent: the first rule it misses shows under the field.
	let passwordError = $state<string | null>(null);
	const checkPassword = (cancel: () => void) => {
		const problem = newPasswordError(password, repeat);
		passwordError = problem ? t()(problem) : null;
		if (problem) cancel();
		return !problem;
	};

	$effect(() => {
		if (form?.values) {
			username = form.values.username ?? username;
			gender = form.values.gender === 'F' ? 'F' : 'M';
			look = form.values.look ?? '';
		}
	});
	$effect(() => {
		if (!(data.looks[gender] as readonly string[]).includes(look)) look = data.looks[gender][0];
	});
</script>

<svelte:head>
	<title>{t()('Create account')} - {data.site.hotelName}</title>
</svelte:head>

<div class="col-span-12">
	<div class="flex w-full flex-col gap-y-8 rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		<div class="flex gap-x-2">
			<div class="hotel-icon relative flex max-h-[50px] min-h-[50px] max-w-[50px] min-w-[50px] rounded-full"></div>
			<div>
				<p class="font-semibold">{t()('Create your account!')}</p>
				<p class="text-gray-500">{t()('Create a free account, and be a part of a fun online world!')}</p>
			</div>
		</div>

		{#if data.registrationDisabled}
			<p class="rounded bg-red-500 p-3 text-white">{t()('Registration is disabled.')}</p>
		{:else if sent}
			<p class="rounded bg-green-600 p-3 text-white" role="status">{sent}</p>
		{:else}
			<div class="flex w-full justify-between gap-8">
				<form
					method="POST"
					class="w-full lg:max-w-[420px]"
					oninput={() => (passwordError = null)}
					{@attach enhance(({ cancel }) => {
						if (nameCheck.state === 'taken') {
							cancel();
							document.getElementById('username')?.focus();
							return;
						}
						if (!checkPassword(cancel)) return;
						busy = true;
						return async ({ result, update }) => {
							busy = false;
							await update({ reset: false });
							if (result.type === 'failure') captcha?.reset();
						};
					})}
				>
					{#if data.notice}<p class="mb-4 rounded bg-red-500 p-3 text-white" role="alert">{data.notice}</p>{/if}
					{#if errors.registration}<p class="mb-4 rounded bg-red-500 p-3 text-white">{errors.registration}</p>{/if}

					{#if data.socialProviders.length > 0}
						<div class="mb-6"><SocialButtons divider={false} /></div>
						<div class="mb-4 flex items-center gap-x-3 text-xs font-semibold uppercase text-gray-500 dark:text-gray-400">
							<span class="h-px flex-1 bg-gray-300 dark:bg-gray-700"></span>{t()('Or')}<span class="h-px flex-1 bg-gray-300 dark:bg-gray-700"></span>
						</div>
					{/if}

					<div>
						<Label for="username">{t()('Username')}</Label>
						<Input name="username" bind:value={username} oninput={() => nameCheck.check(username)} placeholder={t()('Username')} autofocus error={(nameCheck.state === 'taken' ? nameCheck.message : null) ?? errors.username} autocomplete="username" />
						{#if nameCheck.state === 'free'}<p class="mt-1 flex items-center gap-x-1 text-xs text-green-600 dark:text-green-500" aria-live="polite"><span class="w-3 flex-none text-center font-bold">✓</span>{t()('This name is free.')}</p>{/if}
						<p class="mt-1 text-xs text-gray-500">
							{t()('Your username is what you will have to use, when logging into :hotel. It is also what other users will know you as, so make sure you select a username that you like!', { hotel: data.site.hotelName })}
						</p>
					</div>

					<div class="mt-4">
						<Label for="mail">{t()('Email')}</Label>
						<Input name="mail" type="email" value={form?.values?.mail ?? ''} placeholder={t()('Enter your email')} error={errors.mail} autocomplete="email" />
					</div>

					<div class="mt-4 flex flex-col gap-y-6 rounded-md bg-[#efefef] p-3 dark:bg-gray-800">
						<div>
							<Label for="password">{t()('Password')}</Label>
							<Input name="password" type="password" bind:value={password} placeholder={t()('Choose a secure password')} error={passwordError ?? errors.password} autocomplete="new-password" />
							<PasswordRules id="password-rules" {password} />
						</div>
						<div>
							<Label for="password_confirmation">{t()('Repeat Password')}</Label>
							<Input name="password_confirmation" type="password" bind:value={repeat} placeholder={t()('Repeat your chosen password')} autocomplete="new-password" />
							<PasswordMatch {password} {repeat} />
						</div>
					</div>

					<fieldset class="mt-4 rounded-md bg-[#efefef] p-3 dark:bg-gray-800">
						<legend class="sr-only">{t()('Look')}</legend>
						<div class="mb-2 flex gap-x-4">
							{#each [['M', 'Boy'], ['F', 'Girl']] as const as [value, label] (value)}
								<label class="flex items-center gap-x-2 font-semibold">
									<input type="radio" name="gender" {value} bind:group={gender} />
									{t()(label)}
								</label>
							{/each}
						</div>
						<div class="flex gap-x-2">
							{#each data.looks[gender] as figure (figure)}
								<label class={['cursor-pointer rounded border-4', look === figure ? 'border-[var(--atom-accent,#eeb425)]' : 'border-transparent']}>
									<input type="radio" name="look" value={figure} bind:group={look} class="sr-only" />
									<img src={`${data.site.avatarImager}${figure}&direction=2&head_direction=3&gesture=sml`} alt={t()('Look')} class="h-[110px]" />
								</label>
							{/each}
						</div>
						{#if errors.look}<p class="mt-1 text-xs italic text-red-500">{errors.look}</p>{/if}
					</fieldset>

					{#if data.requiresBetaCode}
						<div class="mt-4">
							<Label for="beta_code">{t()('Beta code')}</Label>
							<Input name="beta_code" value={form?.values?.beta_code ?? ''} placeholder={t()('Enter your beta code')} error={errors.beta_code} autocomplete="off" />
						</div>
					{/if}

					<div class="mt-4 flex flex-col gap-y-1 rounded-md bg-[#efefef] p-3 dark:bg-gray-800">
						<label class="flex items-center gap-x-3 text-sm font-semibold text-gray-700 dark:text-gray-400">
							<input id="terms" type="checkbox" name="terms" class="rounded" />
							<a href="/help-center/rules" target="_blank" class="hover:underline">{t()('I accept the :hotel terms & rules.', { hotel: data.site.hotelName })}</a>
						</label>
						{#if errors.terms}<p class="text-xs italic text-red-500">{errors.terms}</p>{/if}
					</div>

					<input type="hidden" name="referral_code" value={data.referralCode} />

					<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
					{#if errors.captcha}<p class="mt-1 text-xs italic text-red-500">{errors.captcha}</p>{/if}

					<div class="mt-4"><PrimaryButton disabled={busy}>{t()('Create account')}</PrimaryButton></div>
				</form>

				<div class="relative hidden w-full md:block">
					<img class="absolute -right-3 -bottom-3 opacity-50" src="/assets/images/hotel.png" alt="" />
				</div>
			</div>
		{/if}
	</div>
</div>
