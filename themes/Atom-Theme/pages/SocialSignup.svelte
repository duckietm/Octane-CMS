<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SocialProvider, SocialSignupData, SocialSignupForm } from '#lib/theme.ts';

	/** A new player who signed in with Google / Facebook / Apple picks a hotel name and a look. */
	let { data, form }: { data: SocialSignupData; form: SocialSignupForm } = $props();
	const t = useTranslator();
	const errors = $derived(form?.errors ?? {});
	const PROVIDER_NAMES: Record<SocialProvider, string> = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
	const providerName = $derived(data.signup ? PROVIDER_NAMES[data.signup.provider as SocialProvider] : '');
	let gender = $state<'M' | 'F'>('M');
	let look = $state('');
	let busy = $state(false);

	$effect(() => {
		if (form?.values) {
			gender = form.values.gender === 'F' ? 'F' : 'M';
			look = form.values.look ?? '';
		}
	});
	$effect(() => {
		if (!(data.looks[gender] as readonly string[]).includes(look)) look = data.looks[gender][0];
	});
</script>

<svelte:head><title>{t()('Create account')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex justify-center">
	<div class="w-full max-w-xl rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		{#if data.notice || !data.signup}
			<h1 class="mb-3 text-xl font-semibold">{t()('Login with one of these')}</h1>
			<p class="mb-5 rounded bg-[#efefef] p-3 text-sm dark:bg-gray-800">{t()(data.notice ?? 'The sign-in did not work. Please try again.')}</p>
			<div class="flex gap-x-4 text-sm font-semibold">
				<a href="/" class="hover:underline">{t()('Home')}</a>
				<a href="/register" class="hover:underline">{t()('Create an account')}</a>
			</div>
		{:else}
			<h1 class="text-xl font-semibold">{t()('Almost there!')}</h1>
			<p class="mb-5 text-sm text-gray-600 dark:text-gray-400">
				{t()('You signed in with :provider. Choose the name and look you will have in :hotel.', { provider: providerName, hotel: data.site.hotelName })}
			</p>

			<form
				method="POST"
				class="flex flex-col gap-y-4"
				{@attach enhance(() => {
					busy = true;
					return async ({ update }) => {
						busy = false;
						await update({ reset: false });
					};
				})}
			>
				{#if errors.registration}<p class="rounded bg-red-500 p-3 text-white">{errors.registration}</p>{/if}

				<div>
					<Label for="username">{t()('Username')}</Label>
					<Input name="username" value={form?.values?.username ?? data.signup.username} placeholder={t()('Username')} autofocus error={errors.username} autocomplete="username" />
				</div>

				<div>
					<Label for="mail">{t()('Email')}</Label>
					<Input name="mail" type="email" value={form?.values?.mail ?? data.signup.mail} placeholder={t()('Enter your email')} error={errors.mail} autocomplete="email" />
				</div>

				<fieldset class="rounded-md bg-[#efefef] p-3 dark:bg-gray-800">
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
					<div>
						<Label for="beta_code">{t()('Beta code')}</Label>
						<Input name="beta_code" value={form?.values?.beta_code ?? ''} placeholder={t()('Enter your beta code')} error={errors.beta_code} autocomplete="off" />
					</div>
				{/if}

				<div class="flex flex-col gap-y-1 rounded-md bg-[#efefef] p-3 dark:bg-gray-800">
					<label class="flex items-center gap-x-3 text-sm font-semibold text-gray-700 dark:text-gray-400">
						<input type="checkbox" name="terms" class="rounded" />
						<a href="/help-center/rules" target="_blank" class="hover:underline">{t()('I accept the :hotel terms & rules.', { hotel: data.site.hotelName })}</a>
					</label>
					{#if errors.terms}<p class="text-xs italic text-red-500">{errors.terms}</p>{/if}
				</div>

				<PrimaryButton disabled={busy}>{t()('Create account')}</PrimaryButton>
			</form>
		{/if}
	</div>
</div>
