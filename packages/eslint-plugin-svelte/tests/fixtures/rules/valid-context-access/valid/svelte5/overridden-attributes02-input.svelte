<script>
	import { getContext } from 'svelte';

	const assigned = {};
	assigned.onclick = () => {};
	const merged = { onclick: () => getContext('user'), ...assigned };

	export const exported = {};
	exported.onclick = () => {};
</script>

<button onclick={() => getContext('user')} {...assigned}>Click</button>
<button onclick={() => getContext('user')} {...exported}>Click</button>
<button {...merged}>Click</button>
