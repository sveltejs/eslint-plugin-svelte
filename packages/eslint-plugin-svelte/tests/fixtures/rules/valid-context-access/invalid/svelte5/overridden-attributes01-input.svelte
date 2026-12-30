<script>
	import { getContext } from 'svelte';

	let { onclick, onfocus, ...rest } = $props();
	const attrs = { onfocus };
	const conditional = onclick ? { onclick } : {};
	const handlers = { onclick: () => getContext('user'), ...attrs }; // error
</script>

<button onclick={() => getContext('user')} {...attrs}>Click</button>
<button onclick={() => getContext('user')} {...conditional}>Click</button>
<button onclick={() => getContext('user')} {...rest}>Click</button>
<button {...attrs} onclick={() => getContext('user')}>Click</button>
<button {...handlers}>Click</button>
