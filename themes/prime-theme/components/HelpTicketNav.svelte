<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * help group: the navigation above the Prime ticket pages (help-center/tickets/partials/navigation.blade.php).
	 * The CMS keeps a player's tickets in the help center, so "My tickets" leads there.
	 */
	let { active, manage = false }: { active: 'mine' | 'create' | 'manage' | null; manage?: boolean } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
</script>

<nav class="hp-ticket-nav" aria-label={t('Ticket navigation')}>
	<a href="/help-center"><span>?</span> {t('Help center')}</a>
	<a class={[active === 'mine' && 'is-active']} href="/help-center#meine-tickets"><span>⌁</span> {t('My tickets')}</a>
	<a class={[active === 'create' && 'is-active']} href="/help-center/tickets/create"><span>＋</span> {t('Create a ticket')}</a>
	{#if manage}
		<a class={[active === 'manage' && 'is-active']} href="/help-center/tickets/all"><span>⚙</span> {t('Ticket management')}</a>
	{/if}
</nav>
