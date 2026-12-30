<script>
	import { getContext } from 'svelte';

	async function load() {
		try {
			return await Promise.reject('offline');
		} catch {
			return getContext('a'); // error
		}
	}

	async function awaitBeforeReturn(promise) {
		try {
			const value = await promise;
			return value;
		} catch {
			getContext('a'); // error
		}
		getContext('b'); // error
	}

	async function throwing(promise) {
		try {
			throw await promise;
		} catch {
			getContext('a'); // error
		}
	}

	async function withFinally(promise) {
		try {
			return await promise;
		} finally {
			getContext('a'); // error
		}
	}

	async function awaitInCatch(promise) {
		try {
			promise();
		} catch {
			return await promise;
		} finally {
			getContext('a'); // error
		}
	}

	async function nested(promise) {
		try {
			try {
				return await promise;
			} finally {
				console.log('done');
			}
		} catch {
			getContext('a'); // error
		}
	}

	async function forAwait(stream) {
		try {
			for await (const item of stream) return item;
		} catch {
			getContext('a'); // error
		}
	}

	async function innerCatchThrows(promise) {
		try {
			try {
				return await promise;
			} catch (e) {
				throw new Error('failed', { cause: e });
			}
		} catch {
			getContext('a'); // error
		}
	}

	async function innerCatchAwaits(promise) {
		try {
			try {
				return promise();
			} catch {
				return await promise;
			}
		} catch {
			getContext('a'); // error
		} finally {
			getContext('b'); // error
		}
	}

	async function outerFinally(promise) {
		try {
			try {
				return await promise;
			} catch {
				return null;
			}
		} finally {
			getContext('a'); // error
		}
	}
</script>
