<script>
	const { data } = $props();

	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});

	let b = $state(data.b);
	$effect(() => {
		b = data.b;
	});

	let c = $state(data.c);
	$effect(() => {
		c = data.c;
	});

	let d = $state(data.d);
	$effect(() => {
		d = data.d;
	});
</script>

{#each a as row}<input bind:value={row.name} />{/each}
{#each b as { owner }}<button onclick={() => (owner.name = 'foo')}>Rename</button>{/each}
{#await c then row}<input bind:value={row.name} />{/await}
{#each d as row}
	{@const owner = row.owner}
	<input bind:value={owner.name} />
{/each}
