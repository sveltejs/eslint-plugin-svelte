<script>
	import * as svelte from 'svelte';
	import { getContext, onMount } from 'svelte';

	// Another function can be called in these places.
	function theme(read = getContext) {
		return read('theme');
	}
	const withOption = ({ read = svelte.getContext } = {}) => read('theme');
	let replaced = getContext;
	replaced = () => 'light';
	let assigned;
	assigned = getContext;
	const { read = getContext } = { read: () => 'light' };
	const either = Math.random() > 0.5 ? getContext : () => 'light';
	const run = (hook = onMount) => {
		hook(() => getContext('a'));
	};
	run((callback) => callback());
</script>

<button on:click={() => theme(() => 'light')}>Click</button>
<button on:click={() => withOption({ read: () => 'light' })}>Click</button>
<button on:click={() => replaced('theme')}>Click</button>
<button on:click={() => assigned('theme')}>Click</button>
<button on:click={() => read('theme')}>Click</button>
<button on:click={() => either('theme')}>Click</button>
