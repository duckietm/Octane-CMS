<script lang="ts">
	/** A help center box as the site shows it: big (main column, picture at the left) or small (right column). */
	let { values }: { values: Record<string, string> } = $props();
	const small = $derived(values.small_box === '1');
</script>

<!-- Saved text arrives cleaned (on save and again when the form loads); only what is typed right now, by this staff member in their own browser, is shown as typed. -->
<div class={['hk-article-preview hk-box-preview', small && 'hk-box-preview-small']}>
	<p class="hk-article-preview-title">{values.name || '…'}</p>
	<div class="hk-box-preview-main">
		{#if values.image_url && !small}<img src={values.image_url} alt="" class="hk-box-preview-img" />{/if}
		<div class="hk-article-preview-body min-w-0 flex-1">
			{@html values.content}
			{#if values.button_text && values.button_url}
				<span class="hk-box-preview-btn" style:background-color={values.button_color} style:border-color={values.button_border_color}>{values.button_text}</span>
			{/if}
		</div>
	</div>
</div>
