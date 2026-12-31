<svelte:options customElement="my-element" />

{#if $$slots.a}
	<slot name="a" />
{/if}
