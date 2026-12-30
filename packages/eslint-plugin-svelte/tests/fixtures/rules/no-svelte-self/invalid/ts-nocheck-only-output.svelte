<script lang="ts">
	// @ts-nocheck
	import TsNocheckOnlyInput from './ts-nocheck-only-input.svelte';
</script>

{#if $$props.depth > 0}
	<TsNocheckOnlyInput depth={$$props.depth - 1} />
{/if}
