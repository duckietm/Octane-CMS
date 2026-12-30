<script lang="ts">
	import MailVerification from '#theme/components/MailVerification.svelte';
	import { enhance } from '$app/forms';
	import DesignModeCard from '../../Atom-Theme/components/DesignModeCard.svelte';
	import SocialButtons from '../../Atom-Theme/components/SocialButtons.svelte';
	import SettingsMenu from '../components/SettingsMenu.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsAccountData, SettingsAccountForm, SocialProvider } from '#lib/theme.ts';

	/**
	 * habbo-origins' account settings: name, email and motto, the game preferences, connected accounts, seasonal designs
	 * and removing all friends, as sections of one Origins page beside the settings menu. Same forms as Atom's page.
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
	const keep = () => async ({ update }: { update: (options: { reset: boolean }) => Promise<void> }) => update({ reset: false });

	const providerNames: Record<string, string> = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
	const social = $derived(data.social);
	const linked = $derived(new Set(social.links.map((row: { provider: string }) => row.provider)));
	const unlinked = $derived(social.providers.filter((provider: SocialProvider) => !linked.has(provider)));

	const preferenceLabels: Record<string, string> = {
		friend_requests: 'Allow friend requests',
		room_invites: 'Allow room invites',
		following: 'Allow friends to follow me',
		camera_follow: 'Camera follows my avatar',
		old_chat: 'Use the old chat'
	};
</script>

<svelte:head><title>{t('Account settings')} - {data.site.hotelName}</title></svelte:head>

{#snippet notice(ok: string | null, problem?: string | null)}
	{#if ok}<p class="ho-notice ho-notice-ok" role="status">{ok}</p>{/if}
	{#if problem}<p class="ho-notice ho-notice-error" role="alert">{problem}</p>{/if}
{/snippet}

<div class="ho-settings">
	<SettingsMenu />
	<div class="ho-settings-main">
		<h1 class="ho-title ho-title-big">{t('Account settings')}</h1>

		<section class="ho-section">
			<form method="POST" action="?/update" {@attach enhance(keep)} class="ho-settings-form">
				{@render notice(success('update'), errors.account)}
				{#if account.canChangeName}
					<label for="username">{t('Username')}</label>
					<input id="username" name="username" class="ho-field" value={account.username} autocomplete="username" required aria-invalid={errors.username ? 'true' : undefined} aria-describedby="username-help" />
					{#if errors.username}<p class="ho-field-error" role="alert">{errors.username}</p>{/if}
					<p id="username-help" class="ho-field-help">{t('You can change your username once.')}</p>
				{/if}
				<label for="mail">{t('Email')}</label>
				<input id="mail" name="mail" type="email" class="ho-field" bind:value={mail} autocomplete="email" required aria-invalid={errors.mail ? 'true' : undefined} />
				{#if errors.mail}<p class="ho-field-error" role="alert">{errors.mail}</p>{/if}
				{#if mail !== account.mail}
					<label for="current_password">{t('Current password')}</label>
					<input id="current_password" name="current_password" type="password" class="ho-field" autocomplete="current-password" required aria-invalid={errors.current_password ? 'true' : undefined} />
					{#if errors.current_password}<p class="ho-field-error" role="alert">{errors.current_password}</p>{/if}
				{/if}
				<label for="motto">{t('Motto')}</label>
				<input id="motto" name="motto" class="ho-field" value={account.motto} autocomplete="off" aria-invalid={errors.motto ? 'true' : undefined} />
				{#if errors.motto}<p class="ho-field-error" role="alert">{errors.motto}</p>{/if}
				<button class="ho-button ho-button-green">{t('Save')}</button>
			</form>
			<MailVerification check={data.mailCheck} />
		</section>

		<section class="ho-section">
			<h2 class="ho-title">{t('Preferences')}</h2>
			<form method="POST" action="?/preferences" {@attach enhance(keep)} class="ho-settings-form">
				{@render notice(success('preferences'), errors.preferences)}
				<div class="ho-settings-checks">
					{#each Object.entries(account.preferences) as [name, on] (name)}
						<label class="ho-settings-check"><input type="checkbox" {name} checked={on === true} /> {t(preferenceLabels[name] ?? name)}</label>
					{/each}
				</div>
				<button class="ho-button ho-button-green">{t('Save')}</button>
			</form>
		</section>

		{#if social.providers.length > 0 || social.links.length > 0}
			<section class="ho-section">
				<h2 class="ho-title">{t('Connected accounts')}</h2>
				<p class="ho-field-help ho-settings-intro">{t('Log in with Google, Facebook or Apple instead of your password. Without a password of your own, set one through "Did you forget your password?" before you disconnect the last one.')}</p>
				{#if social.result}{@render notice(social.result.ok ? t(social.result.text) : null, social.result.ok ? null : t(social.result.text))}{/if}
				{@render notice(success('unlinkSocial'), errors.social)}
				{#each social.links as row (row.provider)}
					<form method="POST" action="?/unlinkSocial" {@attach enhance()} class="ho-settings-linked">
						<div>
							<b>{providerNames[row.provider] ?? row.provider}</b>
							{#if row.email}<small>{row.email}</small>{/if}
						</div>
						<input type="hidden" name="provider" value={row.provider} />
						<button class="ho-button">{t('Disconnect')}</button>
					</form>
				{/each}
				{#if unlinked.length > 0}<div class="ho-settings-social"><SocialButtons providers={unlinked} link divider={false} /></div>{/if}
			</section>
		{/if}

		<section class="ho-section">
			<DesignModeCard mode={data.designMode} />
		</section>

		<section class="ho-section ho-settings-danger">
			<h2 class="ho-title">{t('Remove all friends')}</h2>
			<p>{t('This removes every friend from your friend list. You must be offline.')}</p>
			<form method="POST" action="?/removeFriends" {@attach enhance(({ cancel }) => { if (!confirm(t('Remove all friends?'))) cancel(); })} class="ho-settings-form">
				{@render notice(success('removeFriends'), errors.friends)}
				<button class="ho-button ho-button-red">{t('Remove all friends')}</button>
			</form>
		</section>
	</div>
</div>
