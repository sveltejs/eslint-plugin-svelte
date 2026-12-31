<svelte:boundary>
	{@const retry = 'Retry'}
	{#snippet action()}
		<button onclick={retry}>{retry}</button>
	{/snippet}
	{@render action()}
</svelte:boundary>
