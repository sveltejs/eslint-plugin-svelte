<script>
	import { getContext } from 'svelte';

	async function repeat() {
		let next;
		do {
			next = await Promise.resolve(null);
		} while (next);
		return getContext('theme');
	}

	async function nested(kind) {
		switch (kind) {
			default: {
				{
					await Promise.resolve();
				}
				getContext('a');
			}
		}
	}

	async function cleanup(run) {
		try {
			run();
		} catch {
			console.log('error');
		} finally {
			await Promise.resolve();
		}
		getContext('b');
	}

	async function jumpAfter(remote) {
		do {
			await Promise.resolve();
			if (remote) break;
		} while (remote);
		getContext('c');
	}

	repeat();
	nested('a');
	cleanup(() => {});
	jumpAfter(true);
</script>
