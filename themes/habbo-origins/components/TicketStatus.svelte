<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/** A ticket's state as a small Origins pill: green while open, grey once closed. */
	let { open }: { open: boolean } = $props();
	const t = useTranslator();
</script>

<span class={['ho-ticket-status', open && 'ho-ticket-status-open']}>{open ? t()('Open') : t()('Closed')}</span>
