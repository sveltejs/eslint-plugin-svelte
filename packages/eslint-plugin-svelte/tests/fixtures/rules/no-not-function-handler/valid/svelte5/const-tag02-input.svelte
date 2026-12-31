<script>
	const handlers = { click: () => {} };
	const { click } = handlers;
</script>

{#if true}
	{@const onClick = click}
	{@const { click: destructured } = handlers}
	<button onclick={onClick}>click</button>
	<button onclick={destructured}>click</button>
{/if}
