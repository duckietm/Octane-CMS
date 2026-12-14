<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { VerifyMailData } from '#lib/theme.ts';

	/** Where the link in the verification mail leads: whether the address is now confirmed. Every theme uses this page. */
	let { data }: { data: VerifyMailData } = $props();
	const t = useTranslator();
	const TEXT = {
		verified: { title: 'Email address confirmed', body: 'Thank you! Your email address is confirmed.' },
		expired: { title: 'This link does not work', body: 'It was used already or is older than 24 hours. Ask for a new one in your account settings.' },
		changed: { title: 'This link does not work', body: 'Your email address changed after the link was sent. Ask for a new one in your account settings.' }
	} as const;
	const text = $derived(TEXT[data.result as keyof typeof TEXT] ?? TEXT.expired);
</script>

<svelte:head><title>{t()(text.title)} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex justify-center">
	<div class="w-full max-w-lg rounded-lg border border-current/15 bg-current/5 p-6" role={data.result === 'verified' ? 'status' : 'alert'}>
		<h1 class="mb-2 text-xl font-semibold">{t()(text.title)}</h1>
		<p class="mb-4 opacity-75">{t()(text.body)}</p>
		<a href={data.user ? '/user/settings/account' : '/'} class="inline-block rounded border border-current/30 px-4 py-2 font-semibold hover:bg-current/10">{data.user ? t()('Account settings') : t()('Home')}</a>
	</div>
</div>
