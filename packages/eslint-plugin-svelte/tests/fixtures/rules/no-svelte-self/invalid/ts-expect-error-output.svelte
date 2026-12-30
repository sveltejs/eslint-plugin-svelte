<script lang="ts">
	import TsExpectErrorInput from './ts-expect-error-input.svelte';
	// @ts-expect-error temporarily support old callers

	export let depth: number = '1';
</script>

{#if depth > 0}
	<TsExpectErrorInput depth={depth - 1} />
{/if}
