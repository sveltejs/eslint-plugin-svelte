<script lang="ts">
	import { getContext, setContext, onMount, untrack as u } from 'svelte';
	import { helper } from './x.js';
	let h = () => {
		getContext('w');
	};
	export { h };
	onMount(h);
	let x1: (() => void) | undefined;
	x1 ??= () => {
		getContext('x1');
	};
	onMount(() => x1?.());
	const handlers = {
		a() {
			getContext('ha');
		},
		get b() {
			return getContext('hb');
		}
	} as const;
	onMount(handlers.a);
	onMount(() => (handlers as any)!.a());
	const { a: [first, ...others] = [() => getContext('dd')] } = {} as any;
	onMount(first);
	function make() {
		return { go: () => getContext('go'), stay: () => getContext('stay') };
	}
	onMount(() => make().go());
	make().stay();
	const memo = (() => {
		const c = () => getContext('c');
		return { c };
	})();
	onMount(memo.c);
	helper({ onclick: () => getContext('unknown') });
	helper(() => getContext('imm'));
	onMount(() => {
		helper(() => getContext('imm2'));
	});
	class S {
		#t = () => getContext('priv');
		static {
			getContext('st');
		}
		go = this.#t;
	}
	new S().go();
	const S2 = class {
		run() {
			getContext('s2');
		}
	};
	onMount(() => new S2().run());
	class Base {
		constructor() {
			getContext('base');
		}
	}
	class D extends Base {}
	new D();
	function f({ a, b: { c } }) {
		onMount(a);
		c();
	}
	f({ a: () => getContext('fa'), b: { c: () => getContext('fc') } });
	const seq = (console.log(1), () => getContext('seq'));
	onMount(seq);
	onMount(u(() => () => getContext('u')));
	const g = { r: null as any };
	g.r = () => getContext('gr');
	setTimeout(g.r);
	const each = [() => getContext('ea')];
	onMount(() => {
		for (const e of each) e();
	});
	const cond = Math.random() ? { on: () => getContext('cond') } : null;
	onMount(cond?.on);
	const nest = (fn) => {
		const inner = () => {
			fn();
		};
		inner();
	};
	nest(() => getContext('nest'));
	const nest2 = (fn) => {
		const inner = () => {
			fn();
		};
		onMount(inner);
	};
	nest2(() => getContext('nest2'));
	const debounce = (fn, ms) => {
		let t;
		return (...args) => {
			clearTimeout(t);
			t = setTimeout(() => fn(...args), ms);
		};
	};
	const deb = debounce(() => getContext('deb'), 1);
	deb();
	const swap = (fn) => {
		fn = () => {};
		onMount(fn);
	};
	swap(() => getContext('swap'));
</script>
