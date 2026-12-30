<script>
	import { getContext, setContext } from 'svelte';

	(async function () {
		await Promise.resolve();
		setContext('answer', 42); // error
	})();

	async function notCalled() {
		await Promise.resolve();
		getContext('a'); // error
	}

	async function argument() {
		setContext('a', await Promise.resolve()); // error
	}

	async function maybeAwaited(cond) {
		if (cond) await Promise.resolve();
		getContext('a'); // error
	}

	async function loop(items) {
		for (const item of items) {
			getContext(item); // error
			await Promise.resolve();
		}
	}

	async function forAwait(stream) {
		for await (const item of stream) {
			getContext(item); // error
		}
	}

	async function afterForAwait(stream) {
		for await (const item of stream);
		getContext('a'); // error
	}

	async function caught(promise) {
		try {
			await promise;
		} catch {
			getContext('a'); // error
		}
	}

	async function nested(items) {
		await Promise.resolve();
		items.forEach((item) => getContext(item)); // error
		(() => getContext('b'))(); // error
	}

	async function patterns(promise) {
		const { a = getContext('a') } = await promise; // error
		let b;
		({ b = getContext('b') } = await promise); // error
		for (const { c = getContext('c') } of await promise) console.log(a, b, c); // error
	}

	const handlers = {
		async load() {
			await Promise.resolve();
			getContext('a'); // error
		}
	};

	function helper() {
		getContext('a'); // error
	}
	(async () => {
		await Promise.resolve();
		helper();
	})();
</script>
