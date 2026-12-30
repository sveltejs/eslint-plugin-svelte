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
	for (user.name in data) data.log();
	for (post.name of data.names) data.log();
</script>

<p>{user.name} {post.name}</p>
