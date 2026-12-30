<script>
	import { getContext } from 'svelte';

	let { onclick = () => console.log('override'), onfocus } = $props();
	const attrs = { onclick };
	const nested = { ...attrs, id: 'a' };
	const missing = { onclick: undefined };
	const accessor = {
		get onclick() {
			return undefined;
		}
	};
	const assigned = {};
	assigned.onclick = onclick;
	const state = $state({ onclick });
	const handlers = { onclick: () => getContext('user'), ...attrs };
	const createAttrs = () => ({ onfocus });
</script>

<button onclick={() => getContext('user')} {...attrs}>Click</button>
<button onclick={() => getContext('user')} {...nested}>Click</button>
<button onclick={() => getContext('user')} {...missing}>Click</button>
<button onclick={() => getContext('user')} {...accessor}>Click</button>
<button onclick={() => getContext('user')} {...assigned}>Click</button>
<button onclick={() => getContext('user')} {...state}>Click</button>
<button onclick={() => getContext('user')} {...{ onclick }}>Click</button>
<button onfocus={() => getContext('user')} {...createAttrs()}>Click</button>
<button {...handlers}>Click</button>
