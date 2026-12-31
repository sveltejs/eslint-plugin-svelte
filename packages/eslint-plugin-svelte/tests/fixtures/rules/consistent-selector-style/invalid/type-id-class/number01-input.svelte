<script>
	const columns = 3;
	const next = columns + 1;
	export let items = [];
</script>

<section class={`grid-${columns}`}>
	{#each items as item}
		<div>{item}</div>
	{:else}
		<p class="empty">Nothing</p>
	{/each}
</section>
<i>no class</i>
<i class={`next-${next}`}>next-4</i>
<b>no class</b>
<b class={'sum-' + 1 + 2}>sum-12</b>

<style>
	.grid-3 { display: grid; }
	.empty { color: gray; }
	.next-4 { color: gray; }
	.next-31 { color: gray; }
	.sum-12 { color: gray; }
	.sum-3 { color: gray; }
</style>
