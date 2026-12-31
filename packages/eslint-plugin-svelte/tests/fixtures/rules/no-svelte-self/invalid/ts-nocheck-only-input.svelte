<script lang="ts">
	// @ts-nocheck
</script>

{#if $$props.depth > 0}
	<svelte:self depth={$$props.depth - 1} />
{/if}
