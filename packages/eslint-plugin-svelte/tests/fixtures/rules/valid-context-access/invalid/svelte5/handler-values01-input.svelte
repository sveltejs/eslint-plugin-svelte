<script>
	import { getContext, untrack, flushSync, setContext } from 'svelte';

	let { readOnly, onclick = () => getContext('a'), onfocus = focus } = $props(); // error

	function focus() {
		getContext('b'); // error
	}
	const handler = $derived(readOnly ? undefined : () => getContext('c')); // error
	const handler2 = $derived.by(() => () => getContext('d')); // error
	let handler3 = $state(() => getContext('e')); // error
	const store = $state({ save: () => getContext('f') }); // error

	function save() {
		getContext('g'); // error
	}
	function init() {
		setContext('h', 1); // error
	}
	$effect(() => untrack(init));
	const flushed = () => getContext('i'); // error

	let value = $state('');

	$effect(() => () => getContext('j')); // error
	$effect.pre(() => {
		return () => getContext('k'); // error
	});
	$effect.root(() => {
		setContext('l', 1); // error
	});
	const attachment = () => () => getContext('m'); // error
	const get = () => getContext('n'); // error
	const set = (v) => getContext('o')(v); // error
	const setChecked = (v) => getContext('p')(v); // error
</script>

<button {onclick} {onfocus}>Save</button>
<button onclick={handler}>Save</button>
<button onclick={handler2}>Save</button>
<button onclick={handler3}>Save</button>
<button onclick={store.save}>Save</button>
<button onclick={() => untrack(save)}>Save</button>
<button onclick={() => flushSync(flushed)} {@attach attachment}>Save</button>
<input bind:value={get, set} />
<input type="checkbox" bind:checked={() => value, setChecked} />
{#snippet button(onclick)}
	<button {onclick}>Snippet</button>
{/snippet}
{@render button(save)}
