<script lang="ts">
	import { enhance } from '$app/forms';
	import SettingsMenu from '../components/SettingsMenu.svelte';
	import { formatDateTime } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsSessionLogsData, SettingsSessionLogsForm } from '#lib/theme.ts';

	/** habbo-origins' session logs: where the player is signed in, in the Origins settings frame. */
	let { data, form }: { data: SettingsSessionLogsData; form: SettingsSessionLogsForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const when = (seconds: number) => formatDateTime(new Date(seconds * 1000), data.locale);
</script>

<svelte:head><title>{t('Session logs')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-settings">
	<SettingsMenu />
	<div class="ho-settings-main">
		<h1 class="ho-title ho-title-big">{t('Session logs')}</h1>
		{#if form?.success}<p class="ho-notice ho-notice-ok" role="status">{form.success}</p>{/if}
		<div class="ho-settings-table">
			<table>
				<thead>
					<tr><th>{t('IP address')}</th><th>{t('Browser')}</th><th>{t('Signed in')}</th><th>{t('Last activity')}</th></tr>
				</thead>
				<tbody>
					{#each data.sessions as session, index (index)}
						<tr>
							<td class="ho-settings-ip">{session.ip}{#if session.current} <span class="ho-settings-here">{t('This device')}</span>{/if}</td>
							<td class="ho-settings-agent" title={session.userAgent}>{session.userAgent}</td>
							<td>{when(session.createdAt)}</td>
							<td>{when(session.lastActivity)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<form method="POST" action="?/endOthers" {@attach enhance()} class="ho-settings-end">
			<button class="ho-button ho-button-red">{t('Sign out everywhere else')}</button>
		</form>
	</div>
</div>
