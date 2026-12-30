<script lang="ts">
	import Child from './Child.svelte';
	const { data }: { data: any } = $props();
	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	let post = $state(data.post);
	$effect(() => {
		post = data.post;
	});
	let value = $state(data.value);
	$effect(() => {
		value = data.value;
	});
	const names = $derived(
		post.items.filter((item): item is string => {
			item.done = true;
			return true;
		})
	);
</script>

<input bind:value={user.name!} />
<p>{names.length}</p>
<Child bind:value={value!} />
