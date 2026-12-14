<script lang="ts">
	import MailVerification from '#theme/components/MailVerification.svelte';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsAccountData, SettingsAccountForm, SocialProvider } from '#lib/theme.ts';
	import Alert from '../components/account1-Alert.svelte';
	import PasswordInput from '../components/account1-PasswordInput.svelte';
	import SettingsShell from '../components/account1-SettingsShell.svelte';

	/**
	 * Prime settings, "Konto" (the account section of user/settings/identity.blade.php): the account details, the
	 * in-game preferences (as Prime's toggle lists), the connected sign-ins and removing all friends. Every form and
	 * field of the CMS (?/update, ?/preferences, ?/linkSocial, ?/unlinkSocial, ?/removeFriends) is kept.
	 */
	let { data, form }: { data: SettingsAccountData; form: SettingsAccountForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const account = $derived(data.account);
	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	const success = (action: string) => (form && 'success' in form && form.action === action ? form.success : null);
	let mail = $state('');
	$effect(() => {
		mail = account.mail;
	});

	const providerNames: Record<string, string> = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
	const ORDER: SocialProvider[] = ['facebook', 'google', 'apple'];
	const social = $derived(data.social);
	const linked = $derived(new Set(social.links.map((row: { provider: string }) => row.provider)));
	const unlinked = $derived(ORDER.filter((provider) => social.providers.includes(provider) && !linked.has(provider)));

	const preferenceTexts = $derived<Record<string, [string, string]>>({
		friend_requests: [t('Allow friend requests'), t('Other players may send you friend requests.')],
		room_invites: [t('Allow room invites'), t('Friends may invite you to their rooms.')],
		following: [t('Allow friends to follow me'), t('Friends may follow you into the room you are in.')],
		camera_follow: [t('Camera follows my avatar'), t('The room view moves along with your avatar.')],
		old_chat: [t('Use the old chat'), t('Show chat bubbles the classic way.')]
	});
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<svelte:head><title>{t('Account settings')} - {data.site.hotelName}</title></svelte:head>

<SettingsShell {data} title={t('Account')} text={t('Manage your email and basic account details.')} detail={account.mail || t('No email address set')}>
	<div class="hp-identity-stack">
		<section class="hp-identity-card">
			<div class="hp-identity-card__head"><div><span>{t('Account details')}</span><h2>{t('Your :hotel account', { hotel: data.site.hotelName })}</h2><p>{t('Your avatar is still managed in the client.')}</p></div></div>
			<form method="POST" action="?/update" class="hp-identity-form" use:enhance={keep}>
				{#if success('update')}<Alert icon="✓">{success('update')}</Alert>{/if}
				{#if errors.account}<Alert variant="danger" icon="!">{errors.account}</Alert>{/if}

				<label>
					<span>{t('Username')}</span>
					{#if account.canChangeName}
						<input name="username" value={account.username} autocomplete="username" required />
						<small>{t('You can change your username once.')}</small>
					{:else}
						<input value={account.username} disabled />
						<small>{t('Your username cannot be changed here.')}</small>
					{/if}
					{#if errors.username}<small class="account1-error">{errors.username}</small>{/if}
				</label>
				<label>
					<span>{t('Email address')}</span>
					<input class="hp-sensitive-input" type="email" name="mail" bind:value={mail} required autocomplete="email" />
					<small>{t('Make sure to use an email that you remember, if you ever lose your password, your email will be required.')}</small>
					{#if errors.mail}<small class="account1-error">{errors.mail}</small>{/if}
				</label>
				{#if mail !== account.mail}
					<label>
						<span>{t('Current password')}</span>
						<PasswordInput name="current_password" autocomplete="current-password" required={false} placeholder={t('Only needed to change your email')} />
						<small>{t('Protects your recovery address from changes by other sessions.')}</small>
						{#if errors.current_password}<small class="account1-error">{errors.current_password}</small>{/if}
					</label>
				{/if}
				<label>
					<span>{t('Motto')}</span>
					<input name="motto" value={account.motto} autocomplete="off" />
					<small>{t('Spice up your profile with a nice motto')}</small>
					{#if errors.motto}<small class="account1-error">{errors.motto}</small>{/if}
				</label>
				<button class="hp-identity-button hp-identity-button--primary">{t('Confirm change')}</button>
			</form>
			<MailVerification check={data.mailCheck} />
		</section>

		<form method="POST" action="?/preferences" class="hp-identity-card" use:enhance={keep}>
			<div class="hp-identity-card__head"><div><span>{t('In the hotel')}</span><h2>{t('Preferences')}</h2><p>{t('Decide who may reach you in the hotel.')}</p></div></div>
			{#if success('preferences')}<Alert icon="✓">{success('preferences')}</Alert>{/if}
			{#if errors.preferences}<Alert variant="danger" icon="!">{errors.preferences}</Alert>{/if}
			<div class="hp-toggle-list">
				{#each Object.entries(account.preferences) as [name, on] (name)}
					<label><span><strong>{preferenceTexts[name]?.[0] ?? name}</strong><small>{preferenceTexts[name]?.[1] ?? ''}</small></span><span class="hp-switch"><input type="checkbox" {name} checked={on === true} /><i></i></span></label>
				{/each}
			</div>
			<button class="hp-identity-button hp-identity-button--primary">{t('Save preferences')}</button>
		</form>

		<!-- Seasons and events (housekeeping: Themes → Designs): wear them always, never, or decide per design. -->
		<form method="POST" action="/user/design?/mode" class="hp-identity-card">
			<input type="hidden" name="back" value="/user/settings/account" />
			<div class="hp-identity-card__head"><div><span>{t('Look of the website')}</span><h2>{t('Seasonal designs')}</h2><p>{t('Christmas, summer, events: choose whether the website changes its look with them.')}</p></div></div>
			<div class="hp-choice-grid hp-choice-grid--3">
				{#each [['ask', t('Ask me'), t('Your dashboard asks you about every new design.')], ['always', t('Always join'), t('The website wears every season and event right away.')], ['never', t('Never'), t('The website always keeps its normal look.')]] as [value, title, help] (value)}
					<label class="hp-choice-card">
						<input type="radio" name="mode" {value} checked={(data.designMode ?? 'ask') === value} />
						<i></i>
						<strong>{title}</strong>
						<small>{help}</small>
					</label>
				{/each}
			</div>
			<button class="hp-identity-button hp-identity-button--primary hp-design-mode-save">{t('Save')}</button>
		</form>

		{#if social.providers.length > 0 || social.links.length > 0}
			<section class="hp-identity-card">
				<div class="hp-identity-card__head"><div><span>{t('Connections')}</span><h2>{t('Connected accounts')}</h2><p>{t('Log in with Google, Facebook or Apple instead of your password. Without a password of your own, set one through "Did you forget your password?" before you disconnect the last one.')}</p></div></div>
				{#if social.result}
					{#if social.result.ok}<Alert icon="✓">{t(social.result.text)}</Alert>{:else}<Alert variant="danger" icon="!">{t(social.result.text)}</Alert>{/if}
				{/if}
				{#if success('unlinkSocial')}<Alert icon="✓">{success('unlinkSocial')}</Alert>{/if}
				{#if errors.social}<Alert variant="danger" icon="!">{errors.social}</Alert>{/if}

				{#each social.links as row (row.provider)}
					<form method="POST" action="?/unlinkSocial" class="hp-connection-card is-connected" use:enhance>
						<span class="hp-connection-avatar">{(providerNames[row.provider] ?? row.provider).slice(0, 1)}</span>
						<div><small>{t('Connected as')}</small><strong>{providerNames[row.provider] ?? row.provider}</strong>{#if row.email}<span class="hp-sensitive-email">{row.email}</span>{/if}</div>
						<input type="hidden" name="provider" value={row.provider} />
						<button class="hp-identity-button hp-identity-button--danger">{t('Disconnect')}</button>
					</form>
				{/each}

				{#if unlinked.length > 0}
					<form method="POST" action="?/linkSocial" class="hp-identity-form account1-social">
						<label>
							<span>{t('Enter your current password')}</span>
							<PasswordInput name="current_password" autocomplete="current-password" />
							<small>{t('A new sign-in is only connected after your password is confirmed.')}</small>
						</label>
						<div class="hp-identity-inline-actions">
							{#each unlinked as provider (provider)}
								<button class={['hp-identity-button', 'account1-social__button', `account1-social__button--${provider}`]} name="provider" value={provider}>
									{#if provider === 'facebook'}
										<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#1877f2" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07Z" /></svg>
									{:else if provider === 'google'}
										<svg aria-hidden="true" viewBox="0 0 24 24">
											<path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z" />
											<path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z" />
											<path fill="#FBBC05" d="M5.29 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l4.01-3.1Z" />
											<path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.97 11.97 0 0 0 1.28 6.61l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z" />
										</svg>
									{:else}
										<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M16.37 12.76c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.09-2.01-3.76-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.9-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.8 1.3 10.35.86 1.25 1.89 2.65 3.24 2.6 1.3-.05 1.79-.84 3.36-.84s2.01.84 3.39.81c1.4-.02 2.29-1.27 3.14-2.53.99-1.45 1.4-2.86 1.42-2.93-.03-.01-2.72-1.05-2.74-4.12ZM13.79 5.13c.72-.87 1.2-2.07 1.07-3.27-1.03.04-2.28.69-3.02 1.56-.66.77-1.24 2-1.09 3.18 1.15.09 2.32-.58 3.04-1.47Z" /></svg>
									{/if}
									{t('Connect :provider', { provider: providerNames[provider] })}
								</button>
							{/each}
						</div>
					</form>
				{/if}
			</section>
		{/if}

		<section class="hp-identity-card">
			<div class="hp-identity-card__head"><div><span>{t('Friends list')}</span><h2>{t('Remove all friends')}</h2><p>{t('This removes every friend from your friend list. You must be offline.')}</p></div></div>
			<form
				method="POST"
				action="?/removeFriends"
				class="hp-identity-form"
				use:enhance={({ cancel }) => {
					if (!confirm(t('Remove all friends?'))) cancel();
				}}
			>
				{#if success('removeFriends')}<Alert icon="✓">{success('removeFriends')}</Alert>{/if}
				{#if errors.friends}<Alert variant="danger" icon="!">{errors.friends}</Alert>{/if}
				<button class="hp-identity-button hp-identity-button--danger">{t('Remove all friends')}</button>
			</form>
		</section>
	</div>
</SettingsShell>

<style>
	.hp-design-mode-save {
		margin-top: 18px;
	}

	.account1-error {
		color: #ff8a84 !important;
		font-weight: 700;
	}

	.account1-social__button {
		display: inline-flex;
		align-items: center;
		gap: 9px;
		background: rgba(255, 255, 255, 0.06);
		border: 1px solid rgba(255, 255, 255, 0.1);
		color: #f4f8f4;
	}

	.account1-social__button svg {
		width: 18px;
		height: 18px;
		flex: 0 0 auto;
	}

	.hp-identity-card :global(.hp-ui-alert) {
		margin-bottom: 14px;
	}
</style>
