<script>
	import { getContext, setContext, onMount } from 'svelte';
	const mk = () => getContext('v');
	const vals = [1].map(() => getContext('m'));
	const api = {
		user: getContext('u'),
		load: async () => {
			const x = getContext('x');
			await x;
		}
	};
	api.load();
	const loop = (n) => (n ? loop(n - 1) : getContext('l'));
	loop(1);
	const A = () => B(),
		B = () => A();
	A();
	getContext('z');
	const o = { self: null, f: () => getContext('o') };
	o.self = o;
	o.self.self.f();
	const p = { ...p2, g: () => getContext('p') };
	var p2 = { ...p };
	p.g();
	function id(x) {
		return x;
	}
	id(() => getContext('id'))();
	const k = id({ v: () => getContext('kv') });
	k.v();
	onMount(() => {
		id(1);
		k.other();
	});
	const t = [mk, () => 1];
	t.map((f) => f());
	let s = $state([]);
	s.push(() => getContext('s'));
</script>

{#each t as f, i}{f()}{/each}
{#each [{ v: mk }] as { v }}{v()}<button onclick={() => i}>x</button>{/each}
<Comp {...{ render: mk }} render={mk} items={[mk]} />
<Comp bind:value={() => getContext('cv'), (v) => 1} />
