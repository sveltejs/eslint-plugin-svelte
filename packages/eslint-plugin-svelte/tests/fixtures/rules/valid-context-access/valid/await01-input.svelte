<script>
	import { getContext, setContext } from 'svelte';

	async function fetchData() {
		await fetch('/api');
	}
	const ctx = getContext('key');

	async function init() {
		setContext('a', 1);
		await Promise.resolve();
	}
	init();

	async function operand() {
		async function inner() {
			await Promise.resolve();
		}
		inner();
		getContext('a');
		await getContext('promise');
	}
	operand();

	async function branches(cond) {
		if (cond) {
			await Promise.resolve();
		} else {
			getContext('a');
		}
	}
	branches(ctx);

	async function earlyReturn(cond) {
		if (cond) {
			await Promise.resolve();
			return;
		}
		getContext('a');
	}
	earlyReturn(ctx);

	async function select(kind) {
		switch (kind) {
			case 'a':
				await Promise.resolve();
				break;
			case 'b':
				getContext('a');
				break;
		}
	}
	select(ctx);

	async function target(object) {
		const { a = getContext('a') } = object;
		object[getContext('b')] = await Promise.resolve(a);
	}
	target({});

	async function iterate() {
		for await (const item of getContext('stream')) {
			console.log(item);
		}
	}
	iterate();
</script>
