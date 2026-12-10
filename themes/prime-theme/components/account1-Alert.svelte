<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A Prime notice (components/prime/alert.blade.php): a success, warning or error line above or under a form. */
	let { variant = 'success', icon = '●', title = null, children }: { variant?: 'success' | 'warning' | 'danger'; icon?: string; title?: string | null; children: Snippet } = $props();
</script>

<div class={['hp-ui-alert', `hp-ui-alert--${variant}`]} role={variant === 'danger' ? 'alert' : 'status'}>
	<div class="hp-ui-alert__icon">{icon}</div>
	<div>
		{#if title}<strong>{title}</strong>{/if}
		<span>{@render children()}</span>
	</div>
</div>
