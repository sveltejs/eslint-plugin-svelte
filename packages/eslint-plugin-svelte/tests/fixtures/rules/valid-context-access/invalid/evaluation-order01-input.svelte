<script>
	import { getContext } from 'svelte';

	async function next() {
		const { a = 1 } = await Promise.resolve({});
		const { b = getContext('b') } = {}; // error
		console.log(a, b);
	}
	next();

	async function assignment() {
		let a, b;
		a = await Promise.resolve(1);
		({ b } = getContext('b')); // error
		console.log(a, b);
	}
	assignment();
</script>
