<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { Snippet } from 'svelte';

	/** The settings pages in the 2010 frame: an orange "Settings" box with the four pages beside the page's own boxes. */
	let { children }: { children: Snippet } = $props();
	const t = useTranslator();
	const links = [
		['/user/settings/account', 'Account settings'],
		['/user/settings/password', 'Password'],
		['/user/settings/two-factor', 'Two factor'],
		['/user/settings/session-logs', 'Session logs']
	] as const;
</script>

<div class="classic-settings">
	<nav class="classic-box classic-box-orange classic-settings-menu" aria-labelledby="classic-settings-title">
		<h2 id="classic-settings-title" class="classic-box-title">{t()('Settings')}</h2>
		<ul>
			{#each links as [href, label] (href)}
				<li><a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>{t()(label)}</a></li>
			{/each}
		</ul>
	</nav>
	<div class="classic-settings-main">{@render children()}</div>
</div>
