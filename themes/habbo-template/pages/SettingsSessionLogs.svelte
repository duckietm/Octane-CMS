<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Notice from '#theme/components/Notice.svelte';
	import SettingsBox from '#theme/components/SettingsBox.svelte';
	import SettingsMenu from '#theme/components/SettingsMenu.svelte';
	import SettingsTabs from '#theme/components/SettingsTabs.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsSessionLogsData, SettingsSessionLogsForm } from '#lib/theme.ts';

	/** Where the account is signed in, and a button to sign out everywhere else. On phones each session is a card. */
	let { data, form }: { data: SettingsSessionLogsData; form: SettingsSessionLogsForm } = $props();
	const t = useTranslator();
	const when = (seconds: number) => formatDateTime(new Date(seconds * 1000), data.locale);
</script>

<svelte:head><title>{t()('Session logs')} - {data.site.hotelName}</title></svelte:head>

<SettingsTabs />
<SettingsMenu />

<div class="col-span-12 min-w-0 md:col-span-9">
	<SettingsBox title={t()('Session logs')} level="h1">
		<Notice success={form?.success ?? null} />

		<div class="hb-table-wrap">
			<table class="hb-table hb-sessions">
				<thead>
					<tr><th>{t()('IP address')}</th><th>{t()('Browser')}</th><th>{t()('Signed in')}</th><th>{t()('Last activity')}</th></tr>
				</thead>
				<tbody>
					{#each data.sessions as session, index (index)}
						<tr>
							<td data-label={t()('IP address')} class="hb-sessions-ip">{session.ip}{#if session.current} <span class="hb-sessions-here">{t()('This device')}</span>{/if}</td>
							<td data-label={t()('Browser')}><span class="hb-sessions-agent" title={session.userAgent}>{session.userAgent}</span></td>
							<td data-label={t()('Signed in')}>{when(session.createdAt)}</td>
							<td data-label={t()('Last activity')}>{when(session.lastActivity)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<form method="POST" action="?/endOthers" {@attach enhance()}>
			<button class="hb-btn hb-sessions-end">{t()('Sign out everywhere else')}</button>
		</form>
	</SettingsBox>
</div>

<style>
	.hb-sessions-ip {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		overflow-wrap: anywhere;
	}

	.hb-sessions-here {
		display: inline-block;
		margin-left: 6px;
		padding: 1px 6px;
		border-radius: 3px;
		background: var(--hb-green);
		color: #fff;
		font-family: 'Ubuntu', sans-serif;
		font-size: 12px;
		font-weight: 700;
		white-space: nowrap;
	}

	.hb-sessions-agent {
		display: block;
		max-width: 280px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hb-sessions-end {
		background: #c0392b;
		border-color: #e3685a;
	}

	.hb-sessions-end:hover {
		background: #d44637;
	}

	/* Phones: a card per session, each value under its column name. */
	@media (max-width: 640px) {
		.hb-sessions thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
			white-space: nowrap;
		}

		.hb-sessions,
		.hb-sessions tbody,
		.hb-sessions tr,
		.hb-sessions td {
			display: block;
			width: 100%;
		}

		.hb-sessions tr {
			margin-bottom: 10px;
			padding: 6px 0;
			background: rgb(0 0 0 / 0.18);
		}

		.hb-sessions td {
			padding: 4px 12px;
			border: 0;
		}

		.hb-sessions td::before {
			content: attr(data-label);
			display: block;
			font-family: 'Ubuntu', sans-serif;
			font-size: 11px;
			font-weight: 700;
			text-transform: uppercase;
			color: #9fc8ea;
		}

		.hb-sessions-agent {
			max-width: 100%;
		}

		.hb-sessions-end {
			width: 100%;
		}
	}
</style>
