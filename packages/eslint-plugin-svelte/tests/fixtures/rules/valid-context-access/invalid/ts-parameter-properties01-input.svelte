<script lang="ts">
	import { getContext } from 'svelte';

	class Model {
		constructor(private theme = getContext('theme')) {} // error
	}
</script>

<button on:click={() => new Model()}>Create</button>
