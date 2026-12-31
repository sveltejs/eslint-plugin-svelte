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

	async function heads(cond) {
		if (cond) {
			if (await Promise.resolve(true)) console.log('a');
			getContext('a'); // error
		} else {
			for (const item of await Promise.resolve([])) console.log(item);
			getContext('b'); // error
		}
	}

	async function optionalChain(promise) {
		const theme = (await promise)?.theme;
		getContext(theme); // error
	}

	async function unrelatedOptionalChain(prefs, promise) {
		const theme = [prefs?.theme, await promise].find(Boolean)?.trim();
		getContext(theme); // error
	}

	async function optionalHead(load, prefs, promise) {
		const theme = load(prefs?.url, await promise)?.[prefs?.key]?.trim(prefs);
		getContext(theme); // error
	}

	async function patterns(promise) {
		const { [await promise]: a } = {};
		getContext(a); // error
	}

	async function arguments_(load) {
		load(await Promise.resolve());
		getContext('a'); // error
	}

	async function outerBlock(cond) {
		await Promise.resolve();
		if (cond) {
			getContext('a'); // error
		}
	}

	async function forAwait(stream) {
		for await (const item of stream) {
			console.log(item);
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
