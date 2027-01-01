<svelte:options runes={false} />

{#if $$props.depth > 0}
	<svelte:self depth={$$props.depth - 1}></svelte:self>
{/if}
