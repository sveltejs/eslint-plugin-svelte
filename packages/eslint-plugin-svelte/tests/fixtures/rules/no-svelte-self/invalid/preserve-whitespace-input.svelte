<svelte:options preserveWhitespace />{$$props.name}
{#if $$props.depth > 0}<svelte:self depth={$$props.depth - 1} />{/if}
