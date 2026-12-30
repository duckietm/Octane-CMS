<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsSessionLogsData, SettingsSessionLogsForm } from '#lib/theme.ts';
	import SettingsFrame from '../components/classic/SettingsFrame.svelte';

	let { data, form }: { data: SettingsSessionLogsData; form: SettingsSessionLogsForm } = $props();
	const t = useTranslator();
	const when = (seconds: number) => formatDateTime(new Date(seconds * 1000), data.locale);
</script>

<svelte:head><title>{t()('Session logs')} - {data.site.hotelName}</title></svelte:head>

<SettingsFrame>
	<section class="classic-box">
		<h1 class="classic-box-title">{t()('Session logs')}</h1>
		<div class="classic-box-body">
			<Notice success={form?.success ?? null} />
			<div class="classic-settings-table">
				<table>
					<thead>
						<tr><th>{t()('IP address')}</th><th>{t()('Browser')}</th><th>{t()('Signed in')}</th><th>{t()('Last activity')}</th></tr>
					</thead>
					<tbody>
						{#each data.sessions as session, index (index)}
							<tr>
								<td class="classic-settings-ip">{session.ip}{#if session.current} <span class="classic-settings-current">{t()('This device')}</span>{/if}</td>
								<td class="classic-settings-agent" title={session.userAgent}>{session.userAgent}</td>
								<td>{when(session.createdAt)}</td>
								<td>{when(session.lastActivity)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<form method="POST" action="?/endOthers" {@attach enhance()} class="classic-settings-actions">
				<button class="classic-settings-danger">{t()('Sign out everywhere else')}</button>
			</form>
		</div>
	</section>
</SettingsFrame>
