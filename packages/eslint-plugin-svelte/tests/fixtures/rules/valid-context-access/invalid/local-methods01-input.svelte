<script>
	import { getContext } from 'svelte';

	const { later } = { later: (fn) => setTimeout(fn, 0) };
	later(() => getContext('a')); // error

	class Queue {
		add(fn) {
			setTimeout(fn, 0);
		}
		push = (fn) => setTimeout(fn);
		static schedule(fn) {
			setTimeout(fn);
		}
	}
	const queue = new Queue();
	queue.add(() => getContext('b')); // error
	queue.push(() => getContext('c')); // error
	Queue.schedule(() => getContext('d')); // error
	new Queue().add(() => getContext('e')); // error

	const base = { nested: { later } };
	const { nested } = { ...base };
	nested.later(() => getContext('f')); // error
	const [run] = [later];
	run(() => getContext('g')); // error
</script>
