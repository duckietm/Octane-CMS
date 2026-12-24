<script lang="ts">
	import MailVerification from '#theme/components/MailVerification.svelte';
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import DesignModeCard from '#theme/components/DesignModeCard.svelte';
	import SettingsMenu from '#theme/components/SettingsMenu.svelte';
	import SocialButtons from '#theme/components/SocialButtons.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsAccountData, SettingsAccountForm, SocialProvider } from '#lib/theme.ts';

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

<SettingsMenu />

<div class="col-span-12 flex flex-col gap-4 md:col-span-9">
	<section class="rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		<h1 class="mb-4 text-xl font-semibold">{t()('Account settings')}</h1>
		<form method="POST" action="?/update" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="flex flex-col gap-3">
			<Notice success={success('update')} error={errors.account} />

			{#if account.canChangeName}
				<div>
					<Label for="username">{t()('Username')}</Label>
					<Input name="username" value={account.username} error={errors.username} autocomplete="username" />
					<p class="mt-1 text-xs text-gray-500">{t()('You can change your username once.')}</p>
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
	</section>

	<section class="rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		<h2 class="mb-4 text-lg font-semibold">{t()('Preferences')}</h2>
		<form method="POST" action="?/preferences" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="flex flex-col gap-2">
			<Notice success={success('preferences')} error={errors.preferences} />
			{#each Object.entries(account.preferences) as [name, on] (name)}{const checked = $derived(on === true)}
				<label class="flex items-center gap-2"><input type="checkbox" {name} {checked} class="rounded" /> {t()(preferenceLabels[name] ?? name)}</label>
			{/each}
			<PrimaryButton>{t()('Save')}</PrimaryButton>
		</form>
	</section>

	{#if social.providers.length > 0 || social.links.length > 0}
		<section class="rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
			<h2 class="mb-2 text-lg font-semibold">{t()('Connected accounts')}</h2>
			<p class="mb-3 text-sm text-gray-500">{t()('Log in with Google, Facebook or Apple instead of your password. Without a password of your own, set one through "Did you forget your password?" before you disconnect the last one.')}</p>
			<div class="flex flex-col gap-3">
				{#if social.result}<Notice success={social.result.ok ? t()(social.result.text) : null} error={social.result.ok ? null : t()(social.result.text)} />{/if}
				<Notice success={success('unlinkSocial')} error={errors.social} />
				{#each social.links as row (row.provider)}
					<form method="POST" action="?/unlinkSocial" {@attach enhance()} class="flex items-center justify-between gap-3 rounded-md bg-[#efefef] p-3 dark:bg-gray-800">
						<div class="min-w-0">
							<p class="font-semibold">{providerNames[row.provider] ?? row.provider}</p>
							{#if row.email}<p class="truncate text-xs text-gray-500">{row.email}</p>{/if}
						</div>
						<input type="hidden" name="provider" value={row.provider} />
						<button class="shrink-0 rounded border-2 border-gray-400 px-4 py-1.5 text-sm font-semibold hover:bg-white dark:hover:bg-gray-700">{t()('Disconnect')}</button>
					</form>
				{/each}
				{#if unlinked.length > 0}<SocialButtons providers={unlinked} link divider={false} />{/if}
			</div>
		</section>
	{/if}

	<DesignModeCard mode={data.designMode} />

	<section class="rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		<h2 class="mb-2 text-lg font-semibold">{t()('Remove all friends')}</h2>
		<p class="mb-3 text-sm text-gray-500">{t()('This removes every friend from your friend list. You must be offline.')}</p>
		<form method="POST" action="?/removeFriends" {@attach enhance(({ cancel }) => { if (!confirm(t()('Remove all friends?'))) cancel(); })}>
			<Notice success={success('removeFriends')} error={errors.friends} />
			<button class="mt-2 w-full rounded border-2 border-red-500 bg-red-600 px-6 py-2 font-semibold text-white hover:bg-red-700">{t()('Remove all friends')}</button>
		</form>
	</section>
</div>
