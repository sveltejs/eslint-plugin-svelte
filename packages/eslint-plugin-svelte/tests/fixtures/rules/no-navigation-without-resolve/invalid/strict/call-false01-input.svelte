<script lang="ts">
	import { pushState } from '$app/navigation';

	export let active = false;

	function visit() {
		pushState(active && '#details', {});
		pushState(active ? '#details' : '', {});
	}
</script>

<button on:click={visit}>Details</button>
