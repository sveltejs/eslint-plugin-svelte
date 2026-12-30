<script>
	import { getContext, onMount } from 'svelte';

	function log(mode = getContext('theme')) {
		console.log(mode);
	}
	log();
	log(undefined);

	function schedule({ run = () => getContext('a') } = {}) {
		setTimeout(run, 0);
	}
	const options = { run: () => {} };
	schedule({ run: () => {} });
	schedule(options);
	schedule({ ...options });
	schedule({ options, ...$$props });

	const { save = () => getContext('b') } = { save: () => {} };
	const { level = getContext('level') } = {};

	onMount(() => log('dark'));
	export let mode;
</script>

<button on:click={() => log('dark')}>Dark</button>
<button on:click={() => log(mode)}>Mode</button>
<button on:click={save}>{level}</button>
