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
	let item = $state(data.item);
	$effect(() => {
		item = data.item;
	});
	const matcher = {
		includes(value) {
			value.done = true;
		}
	};
	const list = ['a'];
	list.includes = matcher.includes;
	const picked = data.matcher || item;
	matcher.includes(user);
	list.includes(post);
	picked.includes(item.name);
</script>

<p>{user.name} {post.name} {item.name}</p>
