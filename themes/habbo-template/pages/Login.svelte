<script lang="ts">
	import HeroLogin from '#theme/components/HeroLogin.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LoginData, LoginForm as LoginFormResult } from '#lib/theme.ts';

	/**
	 * The login page (/login) as a hotel box: the dark head, and in the blue body the same login panel as the front
	 * page (the social sign-ins the hotel has keys for, username + password); after logging in the player goes on to
	 * the page that sent them here. The panel reads a failed login (`form`) from the page itself.
	 */
	let { data }: { data: LoginData; form?: LoginFormResult } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Login')} - {data.site.hotelName}</title></svelte:head>

<section class="hb-box hb-modal-box hb-login-page">
	<header class="hb-box-head hb-modal-head">
		<div class="min-w-0">
			<h1 class="hb-condensed">{t()('Login')}</h1>
			<p>{t()('There is currently :online users online', { online: data.online })}</p>
		</div>
	</header>
	<div class="hb-modal-body">
		<HeroLogin providers={data.socialProviders} next={data.next || null} />
	</div>
</section>
