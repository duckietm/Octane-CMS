<script lang="ts">
	import CannedRepliesPage from '#lib/housekeeping/CannedRepliesPage.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<CannedRepliesPage {data} {form} back={{ href: '/housekeeping/tickets', label: 'Help tickets' }} subtitle="Saved answers staff insert into a ticket reply with one click." example={"Hi {player}, the problem has been solved. Have fun in the hotel!"} />
