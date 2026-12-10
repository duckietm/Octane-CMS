<script lang="ts">
	import SectionIndex from '#lib/housekeeping/SectionIndex.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
</script>

<SectionIndex title={t()('Community')} subtitle={t()('Teams, rules, open positions, rare values, help center boxes, help articles, maintenance tasks and the changelog.')} icon="community" resources={data.resources} extra={[{ href: '/housekeeping/community/changelog', title: 'Changelog' }, { href: '/housekeeping/community/help-articles', title: 'Help articles' }]} />
