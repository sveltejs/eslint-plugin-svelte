<script>
	import { getContext, onMount } from 'svelte';

	function save() {
		getContext('save'); // error
	}
	function open(key) {
		getContext(key); // error
	}
	const close = (key) => getContext(key); // error
	const cleanup = () => getContext('cleanup'); // error
	const run = function (key) {
		getContext(key); // error
	};
	const bound = run.bind(null, 'run');
	setTimeout(bound);
	onMount(() => cleanup.bind(null));
	setTimeout(() => {
		(function () {
			getContext('inline'); // error
		}).call(null);
	});
</script>

<button
	on:click={function (event) {
		save.call(this, event);
	}}>Save</button
>
<button on:click={() => close.apply(null, ['close'])}>Close</button>
<button onclick={open.bind(null, 'open')}>Open</button>
