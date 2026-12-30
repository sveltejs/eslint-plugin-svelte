<script lang="ts">
	import { getContext, setContext, onMount, untrack } from 'svelte';
	import { on } from 'svelte/events';
	class Node1 {
		next = this;
		constructor(cb) {
			this.cb = cb;
		}
		run() {
			this.cb();
		}
	}
	const n = new Node1(() => getContext('n1'));
	n.run();
	const self = {
		get me() {
			return self;
		},
		f: () => getContext('sf')
	};
	self.me.f();
	const o: any = { ...o2 };
	var o2: any = { ...o };
	o.later(() => getContext('o'));
	const a1 = b1,
		b1 = a1;
	a1(() => getContext('a1'));
	const arr: any[] = [...arr2],
		arr2 = [...arr];
	arr[0](() => getContext('ar'));
	on(window, 'x', { handleEvent: () => getContext('he') });
	const { log } = console;
	log(() => getContext('lg'));
	const w: any = (window as any)!;
	w.window.self.setTimeout(() => getContext('ww'));
	function outer(cb = inner) {
		cb();
	}
	function inner() {
		getContext('in');
	}
	onMount(() => outer());
	function o3(x, cb = x) {
		onMount(cb);
	}
	o3(() => getContext('o3'), undefined);
	function o4(x, cb = x) {
		onMount(cb);
	}
	o4(
		() => getContext('o4'),
		() => {}
	);
	function rec(n, f = () => rec(n - 1)) {
		getContext('rec');
		if (n) f();
	}
	rec(3);
	const t = untrack(() => ({ go: () => getContext('t') }));
	setTimeout(t.go);
	const p = [1].map((x) => x).map(() => () => getContext('mm'));
	onMount(p[0]);
	const store = setContext('s', { get: () => getContext('g') });
	store.get();
	const cls = {
		K: class {
			m = (f) => setTimeout(f);
		}
	};
	new cls.K().m(() => getContext('ck'));
	[1].forEach.call([1], () => getContext('fc'));
	const pick = (h) => h.a;
	onMount(pick({ a: () => getContext('pa'), b: () => getContext('pb') }));
	const obj2 = { ['x']: () => getContext('cx'), 1: () => getContext('num') };
	onMount(obj2.x);
	const ternary = Math.random() ? setTimeout : (f) => f();
	ternary(() => getContext('te'));
	async function q() {
		try {
			await 1;
		} catch {
		} finally {
		}
		return getContext('q');
	}
	async function q2() {
		l: {
			if (await 1) break l;
		}
		getContext('q2');
	}
	async function q3() {
		const f = async () => {
			await 1;
		};
		f();
		getContext('q3');
	}
</script>

{#snippet s(cb = () => getContext('sn'))}<button onclick={cb}>x</button>{/snippet}
{#snippet s2(cb = () => getContext('sn2'))}<button onclick={cb}>x</button>{/snippet}
{@render s()}{@render s2(() => {})}
