<script>
	import NoScriptInput from './no-script-input.svelte';
</script>

<svelte:options runes={false} />

{#if $$props.depth > 0}
	<NoScriptInput depth={$$props.depth - 1}></NoScriptInput>
{/if}
