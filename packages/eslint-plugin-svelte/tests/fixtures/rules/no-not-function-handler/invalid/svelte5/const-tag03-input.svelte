<script>
	const handlers = { click: () => {}, keydown: () => {} };
</script>

{#if true}
	{@const { click, ...rest } = handlers}
	{@const alias = rest}
	<button onclick={click} onkeydown={rest}>click</button>
	<button onclick={alias}>click</button>
{/if}
