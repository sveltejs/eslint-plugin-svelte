<script>
	import { getContext } from 'svelte';
	import * as library from './library.js';

	class Queue {
		then(callback) {
			callback();
		}
	}
	const queue = new Queue();
	queue.then(() => getContext('a'));
	const imported = new library.Queue();
	imported.then(() => getContext('b'));
	const setup = (window) => {
		const local = new window.Queue();
		local.then(() => getContext('c'));
	};
	setup({ Queue });
	new window.Promise(() => getContext('d'));
</script>
