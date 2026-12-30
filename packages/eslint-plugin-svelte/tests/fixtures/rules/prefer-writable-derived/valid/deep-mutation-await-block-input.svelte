<script>
	const { data } = $props();
	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	let post = $state(data.post);
	$effect(() => {
		post = data.post;
	});
</script>

{#await user then value}<input bind:value={value.name} />{/await}
{#await post.author}...{:then { profile }}<button onclick={() => (profile.name = 'foo')}>x</button
	>{/await}
