<script lang="ts">
	// @ts-expect-error temporarily support old callers

	export let depth: number = '1';
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}
