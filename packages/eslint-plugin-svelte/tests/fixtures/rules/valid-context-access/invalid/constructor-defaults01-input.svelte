<script>
	import { getContext } from 'svelte';

	class Model {
		constructor(theme = getContext('theme'), { mode = getContext('mode') } = {}) {
			this.theme = theme;
			this.mode = mode;
		}
	}

	const Expression = class {
		constructor(
			theme = getContext('theme') // error
		) {
			this.theme = theme;
		}
	};

	class Timer {
		constructor(
			callback = () => getContext('user') // error
		) {
			setTimeout(callback);
		}
	}
	new Timer();
</script>

<button on:click={() => new Model()}>Create</button>
<button on:click={() => new Expression()}>Create</button>
