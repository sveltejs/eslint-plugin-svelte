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
	class Date {
		constructor(value) {
			value.name = 'a';
		}
	}
	new Date(user);
	new data.Model(post);
</script>

<p>{user.name} {post.name}</p>
