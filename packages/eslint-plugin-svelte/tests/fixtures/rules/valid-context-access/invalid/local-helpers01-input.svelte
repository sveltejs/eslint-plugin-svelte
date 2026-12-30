<script>
	import { getContext, setContext, onMount } from 'svelte';

	function later(fn) {
		setTimeout(fn, 0);
	}
	later(() => getContext('a')); // error

	const laterByArrow = (delay, fn = () => getContext('default')) => setTimeout(() => fn(), delay); // error
	laterByArrow(0, () => getContext('b')); // error
	laterByArrow(0);

	function outer(fn) {
		later(fn);
	}
	outer(() => getContext('c')); // error

	function withOptions({ callback }, ...rest) {
		onMount(callback);
		onMount(rest[0]);
	}
	withOptions({ callback: () => getContext('d') }, () => getContext('e')); // error

	async function afterAwait(fn) {
		await Promise.resolve();
		fn();
	}
	afterAwait(() => getContext('f')); // error

	const wrap = (fn) => () => fn();
	onMount(wrap(() => getContext('g'))); // error

	const run = (fn) => fn();
	onMount(() => {
		run(() => getContext('h')); // error
	});
	const init = () => setContext('i', 1); // error
	onMount(() => run(init));

	const scheduler = { add: (fn) => setTimeout(fn) };
	scheduler.add(() => getContext('j')); // error

	class Queue {
		constructor(fn) {
			setTimeout(fn);
		}
	}
	console.log(new Queue(() => getContext('k'))); // error

	((fn) => setTimeout(fn))(() => getContext('l')); // error
</script>
