<script lang="ts">
	import Child from './Child.svelte';
	const Option = {
		some(value) {
			return { value };
		}
	};
	const { data }: { data: any } = $props();
	let selected = $state(Option.some(data.user));
	$effect(() => {
		selected = Option.some(data.user);
	});
	let size = $state(data.box.length);
	$effect(() => {
		size = data.box.length;
	});
	let text = $state(data.box.trim());
	$effect(() => {
		text = data.box.trim();
	});
</script>

<input bind:value={selected.value.name} />
<p>{selected.value.name}</p>
<Child {size} {text} />
