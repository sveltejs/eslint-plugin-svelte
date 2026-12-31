<script>
	let { items } = $props();
</script>

{#each items as item (item)}
	{@const itemClass = ` item-${item}`}
	<b class="btn{itemClass}">1</b>
	<b class="btn{item}">2</b>
{/each}
