<script lang="ts">
	import Child from './Child.svelte';

	const { data } = $props();

	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	const labels = $derived(rows.map((row) => row.name));
	const total = $derived(rows.filter((row) => row.active).length);
	const sorted = $derived.by(() => {
		const [, ...rest] = rows;
		return rest.sort((x, y) => x.rank - y.rank);
	});
	const active = $derived(rows.reduce((sum, row) => (row.active ? sum + 1 : sum), 0));
	const byId = $derived(
		rows.reduce((all, row) => {
			all[row.id] = true;
			return all;
		}, {})
	);
	function complete(i) {
		const next = [...rows];
		next[i] = { ...next[i], done: true };
		rows = next;
	}
	const names = {};
	const ids = [];
	for (const row of rows) {
		names[row.id] = row.name;
		ids.push(row.id);
	}
	const byKey = $derived(
		rows.reduce((all, row) => {
			all[row.key] = row;
			return all;
		}, {})
	);
	function rename() {
		const next = rows.slice();
		next[0] = { ...next[0], name: 'foo' };
		rows = next;
	}
	const price = $derived.by(() => {
		let sum = 0;
		for (const row of rows) sum += row.price;
		return sum;
	});
	function remove(i) {
		rows = rows.slice(0, i).concat(rows.slice(i + 1));
	}
	function update(i) {
		rows = rows.with(i, { ...rows[i], done: true });
		rows = rows.toSpliced(i, 1, { ...rows[i], done: true });
	}
	let id = $state();
	data.load().then((next) => (rows = next));
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (rows = data.rows)} />
<input bind:value={() => rows, (value) => (rows = value.trim())} />
{#each rows as row}{row.name}{/each}
<Child
	{total}
	keys={Object.keys(rows)}
	name={rows[0]?.name ?? ''}
	{remove}
	{update}
	title={rows && rows[0].name}
/>
<select bind:value={id}>
	{#each rows as row}<option value={row.id}>{row.name}</option>{/each}
</select>
{id}
{labels.join()}{sorted.length}
<button onclick={rows.onclick ?? (() => {})}>Click</button>
<Child label={rows[0].name ?? data.fallback} />
<Child {active} />
{byId[1]}
{names[1]}{ids.length}
<button onclick={() => complete(0)}>Complete</button>
{byKey.a.name}
<button onclick={rename}>Rename</button>
<Child {price} />
