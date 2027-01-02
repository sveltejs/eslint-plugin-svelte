<script>
	import { getContext } from 'svelte';

	class Runner {
		then(fn) {
			fn();
		}
		addEventListener(type, fn) {
			fn();
		}
	}
	const runner = new Runner();
	runner.then(() => getContext('a'));
	runner.addEventListener('a', () => getContext('b'));

	const { setTimeout, run = setTimeout } = { setTimeout: (fn) => fn() };
	setTimeout(() => getContext('c'));
	run(() => getContext('d'));
</script>
