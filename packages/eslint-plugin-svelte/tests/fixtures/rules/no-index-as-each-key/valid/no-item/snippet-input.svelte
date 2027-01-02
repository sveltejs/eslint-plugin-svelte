{#each Array(8) as _, i (i)}
	{#snippet badge()}<p>{i}</p>{/snippet}
	{@render badge()}
{/each}
