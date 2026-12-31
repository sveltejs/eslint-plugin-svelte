<script lang="ts">
	import { goto } from '$app/navigation';

	const paths = ['/test', '/other'];

	async function visit() {
		for (const path of paths) await goto(path);
	}
</script>

<button on:click={visit}>Visit</button>
