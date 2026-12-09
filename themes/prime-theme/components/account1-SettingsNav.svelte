<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * The Prime settings navigation (the aside of user/settings/identity.blade.php), with the settings pages Octane CMS
	 * has: account, password, two-factor and session logs, plus the player's dashboard and home.
	 */
	let { username }: { username: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const path = $derived(page.url.pathname);

	const account = $derived([
		{ href: '/user/settings/account', icon: '●', title: t('Account'), text: t('Email and details') },
		{ href: '/user/settings/password', icon: '◆', title: t('Password'), text: t('Secure your access') },
		{ href: '/user/settings/two-factor', icon: '▰', title: t('Two-factor'), text: t('Authenticator app') },
		{ href: '/user/settings/session-logs', icon: '▤', title: t('Session logs'), text: t('Devices and sessions') }
	]);
</script>

<aside class="hp-identity-nav" aria-label={t('Settings')}>
	<div class="hp-identity-nav__title"><span>{t('Prime')}</span><strong>{t('Settings')}</strong></div>
	<a href="/user/me"><i>⌂</i><span><strong>{t('Dashboard')}</strong><small>{t('Back to your page')}</small></span></a>
	<span class="hp-identity-nav__group">{t('Account & protection')}</span>
	{#each account as link (link.href)}
		<a class={path === link.href ? 'is-active' : ''} href={link.href} aria-current={path === link.href ? 'page' : undefined}><i>{link.icon}</i><span><strong>{link.title}</strong><small>{link.text}</small></span></a>
	{/each}
	<span class="hp-identity-nav__group">{t('Personal')}</span>
	<a href={`/home/${encodeURIComponent(username)}`}><i>★</i><span><strong>{t('My home')}</strong><small>{t('Design and showcase')}</small></span></a>
</aside>
