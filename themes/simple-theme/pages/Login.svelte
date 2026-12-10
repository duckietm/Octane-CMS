<script lang="ts">
	import LoginForm from '#theme/components/LoginForm.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LoginData, LoginForm as LoginFormResult } from '#lib/theme.ts';

	/**
	 * The login page (/login) in the 2010 frame: a white box with the glossy blue title bar, the players online, the
	 * login form and the way to join. (A guest on the front page sees the client's login screen instead.)
	 */
	let { data, form }: { data: LoginData; form: LoginFormResult } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Login')} - {data.site.hotelName}</title></svelte:head>

<div class="classic-login">
	<section class="classic-box">
		<h1 class="classic-box-title">{t()('Login')}</h1>
		<div class="classic-box-body">
			<p class="classic-login-online">{t()('There is currently :online users online', { online: data.online })}</p>
			<LoginForm error={form?.loginError ?? null} username={form?.username ?? ''} next={data.next} />
		</div>
	</section>
</div>
