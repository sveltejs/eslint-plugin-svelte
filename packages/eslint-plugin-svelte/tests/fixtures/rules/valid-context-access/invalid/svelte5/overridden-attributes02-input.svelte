<script>
	import { getContext } from 'svelte';

	let { disabled = false } = $props();
	const conditional = {};
	if (disabled) conditional.onclick = () => {};

	const logical = {};
	logical.onclick ??= undefined;

	const inFunction = {};
	const init = () => {
		inFunction.onclick = () => {};
	};

	const deleted = { onclick: () => {} };
	delete deleted.onclick;

	const late = {};
	const merged = { onclick: () => getContext('user'), ...late }; // error
	late.onclick = () => {};
</script>

<button onclick={() => getContext('user')} {...conditional}>Click</button>
<button onclick={() => getContext('user')} {...logical}>Click</button>
<button onclick={() => getContext('user')} {...inFunction} onfocus={init}>Click</button>
<button onclick={() => getContext('user')} {...deleted}>Click</button>
<button {...merged}>Click</button>
