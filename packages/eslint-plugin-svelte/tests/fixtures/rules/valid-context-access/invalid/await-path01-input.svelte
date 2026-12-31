<script>
	import { getContext } from 'svelte';

	let loading = true;

	async function withoutCatch() {
		try {
			await Promise.resolve();
		} finally {
			loading = false;
		}
		return getContext('a');
	}

	async function poll(check) {
		do {
			console.log('checking');
		} while (await check());
		return getContext('b');
	}

	async function bothBranches(remote) {
		if (remote) {
			await Promise.resolve();
		} else {
			await Promise.reject();
		}
		return getContext('c');
	}

	async function earlyReturn(remote) {
		if (!remote) return;
		else await Promise.resolve();
		return getContext('d');
	}

	async function everyCase(kind) {
		switch (kind) {
			case 'a':
				await Promise.resolve();
				break;
			default:
				await Promise.reject();
		}
		return getContext('e');
	}

	async function innerBreak(items) {
		do {
			for (const item of items) if (item) break;
			await Promise.resolve();
		} while (loading);
		return getContext('f');
	}

	async function computedKey() {
		const { [await Promise.resolve('name')]: key } = { name: 'theme' };
		return getContext(key);
	}

	let {
		load = async () => {
			await Promise.resolve();
			return getContext('g');
		}
	} = {};

	async function innerLoop() {
		try {
			const rows = await Promise.resolve([1, 2]);
			for (const row of rows) {
				if (row > 1) break;
				console.log(row);
			}
		} finally {
			loading = false;
		}
		return getContext('h');
	}

	innerLoop();
	load();
	computedKey();
	withoutCatch();
	poll(async () => false);
	bothBranches(loading);
	earlyReturn(loading);
	everyCase('a');
	innerBreak([]);
</script>
