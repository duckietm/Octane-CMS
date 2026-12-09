<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SettingsSessionLogsData, SettingsSessionLogsForm } from '#lib/theme.ts';
	import Alert from '../components/account1-Alert.svelte';
	import SettingsShell from '../components/account1-SettingsShell.svelte';
	import { formatDate, timeAgo } from '../components/prime';

	/**
	 * Prime settings, "Sicherheitszentrale" → active sessions (the security section of user/settings/identity.blade.php):
	 * every device the player is signed in on, with "sign out everywhere else" (?/endOthers). The CMS ends sessions
	 * only all at once, so there is no "end" button per device; device trust and security events have no backend.
	 */
	let { data, form }: { data: SettingsSessionLogsData; form: SettingsSessionLogsForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const when = (seconds: number) => formatDate(data.locale, seconds, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

	/** "Chrome on Windows" from a user agent (the old page showed browser and platform). */
	const device = (agent: string) => {
		const browser = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : '';
		const platform = /Windows/.test(agent) ? 'Windows' : /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Mac OS X/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : '';
		if (browser && platform) return t(':browser on :platform', { browser, platform });
		return browser || platform || t('Unknown device');
	};
</script>

<svelte:head><title>{t('Session logs')} - {data.site.hotelName}</title></svelte:head>

<SettingsShell {data} title={t('Security center')} text={t('Devices and sessions at a glance.')}>
	<div class="hp-identity-stack">
		<section class="hp-identity-card">
			<div class="hp-identity-card__head">
				<div><span>{t('Active sessions')}</span><h2>{t('Where you are signed in')}</h2><p>{t('Every device that is signed in to your account, most recently active first.')}</p></div>
				<form method="POST" action="?/endOthers" use:enhance><button class="hp-text-button">{t('Sign out everywhere else')}</button></form>
			</div>
			{#if form?.success}<Alert icon="✓">{form.success}</Alert>{/if}
			<div class="hp-device-list account1-sessions">
				{#each data.sessions as session, index (index)}
					<article>
						<i>{session.current ? '●' : '◉'}</i>
						<div>
							<strong title={session.userAgent}>{device(session.userAgent)}</strong>
							<small>{session.ip} · {t('Signed in')} {when(session.createdAt)} · {t('Last activity')} {timeAgo(data.locale, session.lastActivity)}</small>
						</div>
						{#if session.current}<b>{t('This device')}</b>{/if}
					</article>
				{:else}
					<div class="hp-identity-empty"><strong>{t('No sessions found')}</strong></div>
				{/each}
			</div>
		</section>
	</div>
</SettingsShell>

<style>
	.hp-identity-card :global(.hp-ui-alert) {
		margin-bottom: 14px;
	}

	/* Prime blurs these lines in streamer mode only; the CMS has no streamer mode. */
	.account1-sessions small {
		filter: none;
		overflow-wrap: anywhere;
	}
</style>
