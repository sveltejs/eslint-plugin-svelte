<script lang="ts">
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

	let e = $state(data.e);
	$effect(() => {
		e = data.e;
	});

	let f = $state(data.f);
	$effect(() => {
		f = data.f;
	});

	let g = $state(data.g);
	$effect(() => {
		g = data.g;
	});

	const form = $state({ picked: [] });
	form.picked.push(a[0]);
	const items = $state([] as any[]);
	items.push(b[0]);
	let picked = $state<any>(null);
	class Queue {
		add(task) {
			task.status = 'queued';
		}
	}
	const queue = new Queue();
	queue.add(d);
	const cache = {};
	let selected = $state<any>();
	selected = cache[0] ??= e[0];
	const filled = $derived(Array(3).fill(f[0]));
	const byId = g.reduce((all, row) => {
		all[row.id] = row;
		return all;
	}, {});
	byId[1].name = 'foo';
</script>

<input bind:value={form.picked[0].name} />
<input bind:value={items[0].name} />
<select bind:value={picked!}><option value={c[0]}>c</option></select>
<input bind:value={picked.name} />
<input bind:value={selected.name} />
<input bind:value={filled[0].name} />
