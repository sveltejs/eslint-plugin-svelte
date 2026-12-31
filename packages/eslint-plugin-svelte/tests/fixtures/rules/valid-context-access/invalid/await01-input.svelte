<script>
	import { getContext, setContext } from 'svelte';

	(async function () {
		await Promise.resolve();
		setContext('answer', 42); // error
	})();

	async function notCalled() {
		const data = await Promise.resolve();
		getContext('a'); // error
		return data;
	}

	async function sameExpression(target) {
		setContext('a', await Promise.resolve()); // error
	}

	async function operand() {
		return (await Promise.resolve(null)) ?? getContext('a'); // error
	}

	async function declarations() {
		const a = await Promise.resolve(1),
			b = getContext('b'); // error
		return [a, b];
	}

	async function sameBranch(cond) {
		if (cond) {
			await Promise.resolve();
			getContext('a'); // error
		}
	}

	async function sameIteration(items) {
		for (const item of items) {
			await Promise.resolve();
			getContext(item); // error
		}
	}

	async function sameBlock(promise) {
		try {
			await promise;
			getContext('a'); // error
		} catch {
			await promise;
			getContext('b'); // error
		}
	}

	async function sameCase(kind) {
		switch (kind) {
			case 'a':
				await Promise.resolve();
				getContext('a'); // error
		}
	}

	async function heads() {
		if (await Promise.resolve(true)) getContext('a'); // error
		for (const item of await Promise.resolve([])) getContext(item); // error
	}

	async function outerBlock(cond) {
		await Promise.resolve();
		if (cond) {
			getContext('a'); // error
		}
	}

	async function forAwait(stream) {
		for await (const item of stream) {
			getContext(item); // error
		}
		getContext('a'); // error
	}

	async function nested(items) {
		await Promise.resolve();
		items.forEach((item) => getContext(item)); // error
		(() => getContext('b'))(); // error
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
