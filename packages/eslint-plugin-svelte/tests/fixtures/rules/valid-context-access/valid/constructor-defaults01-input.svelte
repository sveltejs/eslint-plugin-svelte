<script>
	import { getContext } from 'svelte';

	class Model {
		constructor(theme = getContext('theme'), { mode = getContext('mode') } = {}) {
			this.theme = theme;
			this.mode = mode;
		}
	}
	const model = new Model();

	class Timer {
		constructor(callback = () => getContext('user')) {
			setTimeout(callback);
		}
	}
	new Timer(() => {});
</script>

<button on:click={() => new Model('dark', { mode: 'a' })}>{model.theme}</button>
