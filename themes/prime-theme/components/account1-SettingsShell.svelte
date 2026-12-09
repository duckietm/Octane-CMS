<script lang="ts">
	import '../css/hubbo-prime-home-settings.css';
	import '../css/hubbo-prime-design-collection.css';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LayoutData } from '#lib/theme.ts';
	import type { Snippet } from 'svelte';
	import SettingsNav from './account1-SettingsNav.svelte';

	/**
	 * The frame of the Prime settings pages (user/settings/identity.blade.php): the hero with the section title and
	 * the player card, the settings navigation and the section's cards.
	 */
	let { data, title, text, detail = null, children }: { data: LayoutData; title: string; text: string; detail?: string | null; children: Snippet } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const user = $derived(data.user!);
</script>

<div class="hp-identity-bg" aria-hidden="true"></div>

<div class="hp-identity-page hp-prime-page">
	<div class="hp-identity-shell">
		<section class="hp-identity-hero">
			<div class="hp-identity-hero__copy">
				<span class="hp-identity-kicker"><i></i> {t(':hotel settings', { hotel })}</span>
				<h1>{title}</h1>
				<p>{text}</p>
				<div class="hp-identity-hero__meta">
					<span><b>●</b> {t('Set up personally')}</span>
					<span><b>{user.twoFactorEnabled ? '✓' : '!'}</b> {user.twoFactorEnabled ? t('Two-factor active') : t('Two-factor off')}</span>
				</div>
			</div>
			<div class="hp-identity-profile-card">
				<span class="hp-identity-profile-card__avatar"><img src={`${data.site.avatarImager}${user.look}&direction=2&head_direction=2&gesture=sml&size=m`} alt={user.username} /></span>
				<div><small>{t('Settings for')}</small><strong>{user.username}</strong><span class="hp-sensitive-email">{detail ?? user.motto}</span></div>
				<a href="/user/me">{t('Open dashboard')}</a>
			</div>
		</section>

		<div class="hp-identity-layout">
			<SettingsNav username={user.username} />
			<section class="hp-identity-content">
				{@render children()}
			</section>
		</div>
	</div>
</div>
