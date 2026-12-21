<script lang="ts">
	import CannedRepliesPage from '#lib/housekeeping/CannedRepliesPage.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<CannedRepliesPage {data} {form} back={{ href: '/housekeeping/bans/appeals', label: 'Ban appeals' }} subtitle="Saved answers staff insert into an appeal answer with one click." example={"Hi {player}, the ban stays: sharing an account is not allowed."} />
