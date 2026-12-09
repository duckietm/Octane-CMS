<script lang="ts">
	import LoginForm from '#theme/components/LoginForm.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LoginData, LoginForm as LoginFormResult } from '#lib/theme.ts';

	/** The login page (/login): the login form in a card, with the message of a failed login. */
	let { data, form }: { data: LoginData; form: LoginFormResult } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Login')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex justify-center">
	<div class="w-full max-w-md rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200">
		<h1 class="mb-4 text-xl font-semibold">{t()('Login')}</h1>
		<LoginForm error={form?.loginError ?? null} username={form?.username ?? ''} next={data.next} />
	</div>
</div>
