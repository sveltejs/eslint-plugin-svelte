<script>
	import { getContext } from 'svelte';

	const names = ['save'].flatMap((name) => [getContext(name)]);
	const values = Array.from(['save'], (name) => getContext(name));

	const handlers = ['save', 'open'].map((name) => () => getContext(name));
	const all = [() => {}, ...handlers, () => {}];
	const open = [() => {}, ...handlers];

	// The length can change.
	const changed = ['save'].map((name) => () => getContext(name));
	changed.pop();
	const unknown = [...changed, () => {}];
	const items = ['save'];
	items.push('open');
	const last = [...items, () => getContext('last')];

	const pairs = ['save'].flatMap((name) => [() => {}, () => getContext(name)]);
</script>

<button on:click={all[0]}>{names} {values}</button>
<button on:click={all[3]}>Click</button>
<button on:click={open[0]}>Click</button>
<button on:click={unknown[0]}>Click</button>
<button on:click={last[1]}>Click</button>
<button on:click={pairs[0]}>Click</button>
