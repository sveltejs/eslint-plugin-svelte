<script>
	import { getContext } from 'svelte';

	const defaults = { onclick: () => getContext('a') };
	const noop = { onclick: () => {} };
	const { onclick } = noop;
	const merged = { ...defaults, ...noop };
</script>

<button {...defaults} onclick={() => console.log('override')}>Open</button>
<button {...defaults} {onclick}>Open</button>
<button {...defaults} {...noop}>Open</button>
<button onclick={() => getContext('b')} {...noop}>Open</button>
<button {...merged}>Open</button>
