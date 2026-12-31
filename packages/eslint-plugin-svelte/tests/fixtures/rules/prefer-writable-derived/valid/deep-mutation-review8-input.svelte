<script>
	import { SvelteSet } from 'svelte/reactivity';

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

	const target = {};
	const result = Object.assign(target, d);
	result.owner.name = 'foo';
	const picked = new SvelteSet();
	picked.add(a[0]);
	const editor = {
		set(user) {
			user.name = 'foo';
		}
	};
	editor.set(b);
	const filled = $state([null, null]);
	filled.fill(c);
</script>

{#each picked as row}<input bind:value={row.name} />{/each}
<input bind:value={filled[0].name} />
