<script>
	import { getContext } from 'svelte';

	async function awaitInCatch(run) {
		try {
			getContext('a');
			run();
		} catch {
			await run();
		}
	}

	async function awaitInFunction(run) {
		try {
			run(async () => {
				await run();
			});
			return;
		} catch {
			getContext('a');
		} finally {
			getContext('b');
		}
	}

	async function returnBeforeFinally(promise, cond) {
		try {
			if (cond) return await promise;
		} finally {
			console.log('done');
		}
		getContext('a');
	}

	async function awaitInFinally(run) {
		try {
			run();
		} catch {
			getContext('a');
		} finally {
			await run();
		}
	}
	async function innerCatch(raw) {
		try {
			const url = JSON.parse(raw);
			try {
				return await fetch(url);
			} catch {
				return null;
			}
		} catch {
			return getContext('a');
		}
	}
	innerCatch('invalid');
	console.log(awaitInCatch(), awaitInFunction(), returnBeforeFinally(), awaitInFinally());
</script>
