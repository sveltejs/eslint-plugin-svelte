<script>
	import SpreadOtherInput from './spread-other-input.svelte';
	export let depth;
	$: childProps = { depth: depth - 1 };
</script>

{#if depth > 0}
	<SpreadOtherInput {...childProps} on:select={() => {}} />
{/if}
