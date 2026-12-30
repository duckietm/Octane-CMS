<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthPanel from '#theme/components/AuthPanel.svelte';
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

{#if data.notice || !data.signup}
	<AuthPanel title={t()('Login with one of these')}>
		<p class="hb-notice hb-notice-bad" role="alert">{t()(data.notice ?? 'The sign-in did not work. Please try again.')}</p>
		<div class="hb-social-links">
			<a href="/">{t()('Home')}</a>
			<a href="/register">{t()('Create an account')}</a>
		</div>
	</AuthPanel>
{:else}
	<AuthPanel
		title={t()('Almost there!')}
		lead={t()('You signed in with :provider. Choose the name and look you will have in :hotel.', { provider: providerName, hotel: data.site.hotelName })}
		wide
	>
		<form
			method="POST"
			class="hb-reg-form"
			{@attach enhance(() => {
				busy = true;
				return async ({ update }) => {
					busy = false;
					await update({ reset: false });
				};
			})}
		>
			{#if errors.registration}<p class="hb-notice hb-notice-bad" role="alert">{errors.registration}</p>{/if}

			<div>
				<Label for="username">{t()('Username')}</Label>
				<Input name="username" value={form?.values?.username ?? data.signup.username} placeholder={t()('Username')} autofocus error={errors.username} autocomplete="username" />
			</div>

			<div>
				<Label for="mail">{t()('Email')}</Label>
				<Input name="mail" type="email" value={form?.values?.mail ?? data.signup.mail} placeholder={t()('Enter your email')} error={errors.mail} autocomplete="email" />
			</div>

			<fieldset class="hb-reg-box hb-reg-field hb-look-box">
				<legend class="sr-only">{t()('Look')}</legend>
				<div class="hb-reg-gender">
					{#each [['M', 'Boy'], ['F', 'Girl']] as const as [value, label] (value)}
						<label><input type="radio" name="gender" {value} bind:group={gender} /> {t()(label)}</label>
					{/each}
				</div>
				<div class="hb-reg-looks">
					{#each data.looks[gender] as figure (figure)}
						<label class={look === figure ? 'hb-reg-look-on' : ''}>
							<input type="radio" name="look" value={figure} bind:group={look} class="sr-only" />
							<img src={`${data.site.avatarImager}${figure}&direction=2&head_direction=3&gesture=sml`} alt={t()('Look')} />
						</label>
					{/each}
				</div>
				{#if errors.look}<p class="hb-reg-error">{errors.look}</p>{/if}
			</fieldset>

			{#if data.requiresBetaCode}
				<div>
					<Label for="beta_code">{t()('Beta code')}</Label>
					<Input name="beta_code" value={form?.values?.beta_code ?? ''} placeholder={t()('Enter your beta code')} error={errors.beta_code} autocomplete="off" />
				</div>
			{/if}

			<div class="hb-reg-box hb-reg-field">
				<label class="hb-reg-check">
					<input type="checkbox" name="terms" />
					<a href="/help-center/rules" target="_blank">{t()('I accept the :hotel terms & rules.', { hotel: data.site.hotelName })}</a>
				</label>
				{#if errors.terms}<p class="hb-reg-error">{errors.terms}</p>{/if}
			</div>

			<PrimaryButton disabled={busy}>{t()('Create account')}</PrimaryButton>
		</form>
	</AuthPanel>
{/if}

<style>
	.hb-social-links {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 20px;
		font-weight: 700;
	}

	.hb-social-links a {
		color: var(--hb-link);
	}

	.hb-social-links a:hover {
		text-decoration: underline;
	}

	/* `.hb-reg-form fieldset` takes the padding off; the look box keeps the register page's. */
	.hb-look-box {
		padding: 16px 18px;
	}

	/* The selected look is marked in the hotel's yellow on the register page; keep the keyboard focus visible too. */
	.hb-reg-looks label:has(input:focus-visible) {
		outline: 3px solid #ffd54a;
		outline-offset: 2px;
	}
</style>
