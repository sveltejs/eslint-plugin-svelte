<script>
	import { getContext } from 'svelte';

	function schedule({ run = () => getContext('a') }) {
		setTimeout(run, 0);
	}
	schedule({});

	function withUndefined(first, run = () => getContext('b')) {
		setTimeout(run, first);
	}
	withUndefined(0, undefined);

	function nested({ options: { run = () => getContext('c') } = {} } = {}) {
		setTimeout(run, 0);
	}
	nested();

	function log(mode = getContext('theme')) {
		console.log(mode);
	}

	const list = ([run = () => getContext('d')]) => setTimeout(run);
	list([]);

	const logger = {
		log({ level = getContext('level') } = {}) {
			console.log(level);
		}
	};
</script>

<button on:click={() => log()}>Log</button>
<button on:click={() => logger.log({ message: 'a' })}>Log</button>
