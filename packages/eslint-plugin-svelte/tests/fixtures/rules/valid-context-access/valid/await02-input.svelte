<script>
	import { getContext } from 'svelte';

	// The `await` is not always executed before the call.
	export let remote = false;
	export let items = [];

	async function oppositeConditions() {
		let theme;
		if (remote) theme = await Promise.resolve('dark');
		if (!remote) theme = getContext('theme');
		return theme;
	}

	async function returnInLoop() {
		for (const key of items) {
			const { theme = await Promise.resolve('dark') } = getContext(key);
			return theme;
		}
	}

	async function shortCircuit(options) {
		remote && (await Promise.resolve());
		remote ? await Promise.resolve() : null;
		options.theme ??= await Promise.resolve();
		options.load?.(await Promise.resolve());
		return remote ? await Promise.resolve() : getContext('a');
	}

	async function optionalChains(options) {
		options?.[await Promise.resolve()];
		options?.load(await Promise.resolve());
		options?.load.url[await Promise.resolve()].trim();
		options.load?.().then(String, await Promise.resolve());
		getContext('a');
	}

	async function loops() {
		for (const item of items) await item;
		while (remote) await Promise.resolve();
		for (let i = 0; i < 1; await i) {
			getContext('a');
			break;
		}
		do {
			if (!remote) break;
			await Promise.resolve();
		} while (remote);
		getContext('b');
	}

	async function rejected(run) {
		try {
			run();
			await Promise.resolve();
		} catch {
			getContext('a');
		}
		getContext('b');
	}

	async function labeled() {
		load: {
			if (!remote) break load;
			await Promise.resolve();
		}
		getContext('a');
	}

	async function jumps(kind) {
		do {
			if (kind) continue;
			{
				await Promise.resolve();
			}
		} while (remote);
		outer: {
			{
				if (kind) break outer;
			}
			{
				await Promise.resolve();
			}
		}
		switch (kind) {
			case 'a':
			case await Promise.resolve('b'):
				getContext('a');
		}
	}

	async function breakInFinally(run) {
		leave: {
			try {
				run();
				await Promise.resolve();
			} finally {
				if (remote) break leave;
			}
		}
		getContext('a');
	}

	async function continueToFinally() {
		for (const item of items) {
			try {
				if (item) continue;
				await Promise.resolve();
			} catch {
				await Promise.resolve();
			} finally {
				getContext(item);
			}
		}
	}

	async function errorInCatch(run, parse) {
		try {
			try {
				run();
			} catch {
				parse();
				await Promise.resolve();
			}
			await Promise.resolve();
		} catch {
			console.log('error');
		}
		getContext('a');
	}

	async function breakBeforeTest(check) {
		do {
			if (remote) break;
		} while (await check());
		getContext('a');
	}

	async function hoisted() {
		read();
		await Promise.resolve();
		function read() {
			getContext('a');
		}
	}

	oppositeConditions();
	returnInLoop();
	shortCircuit({});
	optionalChains({});
	loops();
	rejected(() => {});
	labeled();
	jumps('a');
	breakInFinally(() => {});
	continueToFinally();
	errorInCatch(
		() => {},
		() => {}
	);
	breakBeforeTest(async () => false);
	hoisted();
</script>
