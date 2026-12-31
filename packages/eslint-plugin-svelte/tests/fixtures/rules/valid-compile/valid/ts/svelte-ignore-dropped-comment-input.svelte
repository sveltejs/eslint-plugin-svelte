<script lang="ts">
	let { name }: { name: string } = $props();
	const initial = { // svelte-ignore state_referenced_locally
		name
	};
	const list = [ // svelte-ignore state_referenced_locally
		name
	];
</script>

<p>{initial.name}{list}</p>
