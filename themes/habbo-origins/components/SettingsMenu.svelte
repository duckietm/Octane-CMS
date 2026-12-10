<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';

	/** The settings pages' menu in habbo-origins: the steel-blue Origins box, the open page in the yellow of the tabs. */
	const translate = useTranslator();
	const t = $derived(translate());
	const links = [
		['/user/settings/account', 'Account settings'],
		['/user/settings/password', 'Password'],
		['/user/settings/two-factor', 'Two factor'],
		['/user/settings/session-logs', 'Session logs']
	] as const;
</script>

<nav class="ho-settings-menu ho-frame" aria-labelledby="ho-settings-menu-title">
	<h2 id="ho-settings-menu-title" class="ho-signin-head">{t('Settings')}</h2>
	<ul>
		{#each links as [href, label] (href)}
			<li><a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>{t(label)}</a></li>
		{/each}
	</ul>
</nav>
