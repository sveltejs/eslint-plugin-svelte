<script>
	import { getContext, setContext } from 'svelte';

	const onclick = () => getContext('a'); // error
	const action = () => {
		setContext('b', 1);
	};
</script>

<button {onclick}>Click</button>
<button on:click={() => getContext('c')}>Click</button>
<button onclick={() => getContext('d')}>Click</button>
<Child onselect={() => getContext('e')} />
<Child on:select={() => getContext('f')} />
<p use:action>{setContext('g', 1)}</p>
