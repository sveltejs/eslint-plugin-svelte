<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	let { count }: { count: number } = $props();

	function visit() {
		goto(count && resolve('/test'));
		goto((count && resolve('/test')) as string);
	}
</script>

<button onclick={visit}>Go</button>
