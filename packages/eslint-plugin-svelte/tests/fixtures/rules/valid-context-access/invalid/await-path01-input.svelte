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

	load();
	computedKey();
	withoutCatch();
	poll(async () => false);
	bothBranches(loading);
	earlyReturn(loading);
	everyCase('a');
	innerBreak([]);
</script>
