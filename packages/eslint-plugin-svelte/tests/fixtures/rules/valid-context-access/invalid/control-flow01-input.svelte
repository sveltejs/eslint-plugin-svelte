<script lang="ts">
	import { getContext, setContext, onMount } from 'svelte';
	const sc = setContext;
	onMount(() => {
		sc('a', 1);
	});
	const { log } = console;
	async function f1() {
		await 1;
		return getContext('a');
	}
	async function f2() {
		const x = getContext('a') ?? (await 1);
	}
	async function f3() {
		(await 1) || getContext('a');
	}
	async function f4() {
		try {
			getContext('a');
		} finally {
			await 1;
		}
	}
	async function f5() {
		try {
			await 1;
		} finally {
			getContext('a');
		}
	}
	async function f6() {
		while (true) {
			if (getContext('a')) break;
			await 1;
		}
	}
	async function f7() {
		do {
			getContext('a');
		} while (await 1);
	}
	async function f8() {
		do {
			getContext('a');
		} while (false);
		await 1;
	}
	async function f9() {
		throw await 1;
		getContext('a');
	}
	async function f10(a = getContext('a')) {
		await 1;
	}
	async function f11() {
		if (await 1) {
			getContext('a');
		}
	}
	async function f12() {
		await Promise.all([getContext('a'), getContext('b')]);
	}
	async function* g() {
		await 1;
		getContext('a');
	}
	const o = {
		m: () => getContext('a'),
		async n() {
			getContext('b');
			await 1;
		}
	};
	onMount(() => {
		o.m();
	});
	class A {
		x = getContext('a');
		static {
			getContext('b');
		}
		#p = () => getContext('c');
	}
	onMount(() => {
		new A();
	});
	onMount(() => {
		class B {
			static y = getContext('z');
		}
	});
	const { k = getContext('a') } = {} as any;
	export const api = {
		load: async () => {
			await 1;
			for (const x of []) getContext(x);
		}
	};
	label: for (const q of []) {
		getContext(q);
		continue label;
	}
	onMount(function named() {
		if (0) named();
		getContext('a');
	});
	function dbl() {
		getContext('a');
	}
	[1].map(dbl);
	onMount(() => {
		for (const z of [1]) dbl();
	});
	type T = typeof getContext;
	function dflt(cb = () => getContext('q')) {
		cb();
	}
	onMount(() => dflt());
	function two() {
		getContext('e');
	}
	function two2() {
		two();
	}
</script>

{#each [1] as i}{i}{/each}
