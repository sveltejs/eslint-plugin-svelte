<script>
	import { getContext } from 'svelte';

	async function defaults() {
		const { a = await Promise.resolve(1), b = getContext('b') } = {}; // error
		console.log(a, b);
	}
	defaults();

	async function next() {
		const { a = await Promise.resolve(1) } = getContext('a') ?? {};
		const b = getContext('b'); // error
		console.log(a, b);
	}
	next();

	async function member() {
		const values = {};
		values[await Promise.resolve('a')] = getContext('a'); // error
	}
	member();

	async function loop() {
		for (const { a = await Promise.resolve(1) } of getContext('items') ?? []) {
			console.log(a);
			getContext('b'); // error
		}
	}
	loop();

	async function repeated() {
		while (Math.random() > 0.5) {
			// It is after the `await` of the previous iteration.
			const { a = await Promise.resolve(1) } = getContext('a') ?? {}; // error
			console.log(a);
		}
	}
	repeated();

	async function innerDefault(options) {
		const { preferences: { theme = getContext('a') } = await Promise.resolve({}) } = options; // error
		console.log(theme);
	}
	innerDefault({});

	async function innerTarget(values) {
		[values[await Promise.resolve('a')] = getContext('b')] = []; // error
	}
	innerTarget({});

	async function innerKey(options) {
		const { [await Promise.resolve('a')]: a = getContext('c') } = options; // error
		console.log(a);
	}
	innerKey({});

	async function innerLoop(items) {
		// It is after the `await` of the previous item.
		for (const { a: { b = await Promise.resolve(1) } = getContext('d') ?? {} } of items) {
			console.log(b);
		}
	}
	innerLoop([]);
</script>
