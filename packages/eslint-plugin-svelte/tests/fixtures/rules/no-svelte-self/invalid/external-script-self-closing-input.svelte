<script src="./tree.js" />

{#if $$props.depth > 0}
	<svelte:self depth={$$props.depth - 1} />
{/if}
