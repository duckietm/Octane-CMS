<script lang="ts">
	import { enhance } from '$app/forms';
	import Input from '#theme/components/form/Input.svelte';
	import Label from '#theme/components/form/Label.svelte';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import SettingsBox from '#theme/components/SettingsBox.svelte';
	import SettingsMenu from '#theme/components/SettingsMenu.svelte';
	import SettingsTabs from '#theme/components/SettingsTabs.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsPasswordData, SettingsPasswordForm } from '#lib/theme.ts';

	/** Change the password: the current one, then a new one twice. */
	let { data, form }: { data: SettingsPasswordData; form: SettingsPasswordForm } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Password')} - {data.site.hotelName}</title></svelte:head>

<SettingsTabs />
<SettingsMenu />

<div class="col-span-12 min-w-0 md:col-span-9">
	<SettingsBox title={t()('Password')} level="h1">
		<form method="POST" {@attach enhance()} class="hb-set-form">
			<Notice success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
			<div>
				<Label for="current_password">{t()('Current password')}</Label>
				<Input name="current_password" type="password" autocomplete="current-password" />
			</div>
			<div>
				<Label for="password">{t()('New password')}</Label>
				<Input name="password" type="password" autocomplete="new-password" />
				<p class="hb-set-help">{t()('At least 12 characters, with upper and lower case letters, a number and a symbol.')}</p>
			</div>
			<div>
				<Label for="password_confirmation">{t()('Repeat Password')}</Label>
				<Input name="password_confirmation" type="password" autocomplete="new-password" />
			</div>
			<PrimaryButton>{t()('Change password')}</PrimaryButton>
		</form>
	</SettingsBox>
</div>

<style>
	.hb-set-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
		max-width: 28rem;
	}

	.hb-set-help {
		margin-top: 4px;
		font-size: 13px;
		color: #9fc8ea;
	}
</style>
