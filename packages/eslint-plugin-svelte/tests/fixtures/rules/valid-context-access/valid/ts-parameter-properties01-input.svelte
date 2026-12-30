<script lang="ts">
	import { getContext } from 'svelte';

	class Model {
		constructor(private theme = getContext('theme')) {}
	}
	new Model();
</script>

<button on:click={() => new Model('dark')}>Create</button>
