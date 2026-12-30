<script lang="ts">
	import MailVerification from '#theme/components/MailVerification.svelte';
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import SettingsBox from '#theme/components/SettingsBox.svelte';
	import DesignModeCard from '#theme/components/DesignModeCard.svelte';
	import SettingsMenu from '#theme/components/SettingsMenu.svelte';
	import SettingsTabs from '#theme/components/SettingsTabs.svelte';
	import SocialConnect from '#theme/components/SocialConnect.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsAccountData, SettingsAccountForm, SocialProvider } from '#lib/theme.ts';

	/** Name, email and motto; the client preferences; the connected sign-ins; removing every friend. */
	let { data, form }: { data: SettingsAccountData; form: SettingsAccountForm } = $props();
	const t = useTranslator();
	const account = $derived(data.account);
	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	const success = (action: string) => (form && 'success' in form && form.action === action ? form.success : null);
	let mail = $state('');
	$effect(() => {
		mail = account.mail;
	});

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

<svelte:head><title>{t()('Account settings')} - {data.site.hotelName}</title></svelte:head>

<SettingsTabs />
<SettingsMenu />

<div class="col-span-12 flex min-w-0 flex-col gap-6 md:col-span-9">
	<SettingsBox title={t()('Account settings')} level="h1">
		<form method="POST" action="?/update" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="hb-set-form">
			<Notice success={success('update')} error={errors.account} />

			{#if account.canChangeName}
				<div>
					<Label for="username">{t()('Username')}</Label>
					<Input name="username" value={account.username} error={errors.username} autocomplete="username" />
					<p class="hb-set-help">{t()('You can change your username once.')}</p>
				</div>
			{/if}

			<div>
				<Label for="mail">{t()('Email')}</Label>
				<Input name="mail" type="email" bind:value={mail} error={errors.mail} autocomplete="email" />
			</div>

			{#if mail !== account.mail}
				<div>
					<Label for="current_password">{t()('Current password')}</Label>
					<Input name="current_password" type="password" error={errors.current_password} autocomplete="current-password" />
				</div>
			{/if}

			<div>
				<Label for="motto">{t()('Motto')}</Label>
				<Input name="motto" value={account.motto} required={false} error={errors.motto} autocomplete="off" />
			</div>

			<PrimaryButton>{t()('Save')}</PrimaryButton>
		</form>
		<MailVerification check={data.mailCheck} />
	</SettingsBox>

	<SettingsBox title={t()('Preferences')}>
		<form method="POST" action="?/preferences" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="hb-set-form">
			<Notice success={success('preferences')} error={errors.preferences} />
			<div class="hb-set-checks">
				{#each Object.entries(account.preferences) as [name, on] (name)}{const checked = $derived(on === true)}
					<label class="hb-set-check"><input type="checkbox" {name} {checked} /> <span>{t()(preferenceLabels[name] ?? name)}</span></label>
				{/each}
			</div>
			<PrimaryButton>{t()('Save')}</PrimaryButton>
		</form>
	</SettingsBox>

	{#if social.providers.length > 0 || social.links.length > 0}
		<SettingsBox title={t()('Connected accounts')}>
			<p>{t()('Log in with Google, Facebook or Apple instead of your password. Without a password of your own, set one through "Did you forget your password?" before you disconnect the last one.')}</p>
			{#if social.result}<Notice success={social.result.ok ? t()(social.result.text) : null} error={social.result.ok ? null : t()(social.result.text)} />{/if}
			<Notice success={success('unlinkSocial')} error={errors.social} />
			{#each social.links as row (row.provider)}
				<form method="POST" action="?/unlinkSocial" {@attach enhance()} class="hb-set-link">
					<div class="min-w-0">
						<p class="hb-set-link-name">{providerNames[row.provider] ?? row.provider}</p>
						{#if row.email}<p class="hb-set-link-mail">{row.email}</p>{/if}
					</div>
					<input type="hidden" name="provider" value={row.provider} />
					<button class="hb-btn hb-btn-blue hb-set-small">{t()('Disconnect')}</button>
				</form>
			{/each}
			{#if unlinked.length > 0}<SocialConnect providers={unlinked} />{/if}
		</SettingsBox>
	{/if}

	<DesignModeCard mode={data.designMode} />

	<SettingsBox title={t()('Remove all friends')}>
		<p>{t()('This removes every friend from your friend list. You must be offline.')}</p>
		<form method="POST" action="?/removeFriends" class="hb-set-form" {@attach enhance(({ cancel }) => { if (!confirm(t()('Remove all friends?'))) cancel(); })}>
			<Notice success={success('removeFriends')} error={errors.friends} />
			<button class="hb-btn hb-set-danger">{t()('Remove all friends')}</button>
		</form>
	</SettingsBox>
</div>

<style>
	.hb-set-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.hb-set-help {
		margin-top: 4px;
		font-size: 13px;
		color: #9fc8ea;
	}

	.hb-set-checks {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.hb-set-check {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 36px;
		cursor: pointer;
	}

	.hb-set-check input {
		flex: none;
		width: 18px;
		height: 18px;
		accent-color: var(--hb-green);
	}

	.hb-set-link {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 12px 14px;
		background: rgb(0 0 0 / 0.18);
	}

	.hb-set-link-name {
		font-weight: 700;
		color: #fff;
	}

	.hb-set-link-mail {
		overflow: hidden;
		font-size: 13px;
		color: #9fc8ea;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hb-set-small {
		flex: none;
		min-height: 38px;
		padding: 0 16px;
		font-size: 14px;
	}

	.hb-set-danger {
		width: 100%;
		background: #c0392b;
		border-color: #e3685a;
	}

	.hb-set-danger:hover {
		background: #d44637;
	}
</style>
