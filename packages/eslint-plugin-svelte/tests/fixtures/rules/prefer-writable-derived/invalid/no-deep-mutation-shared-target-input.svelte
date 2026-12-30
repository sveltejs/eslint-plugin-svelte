<script>
	const { data } = $props();
	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	let group = $state(data.group);
	$effect(() => {
		group = data.group;
	});
	let link = $state(data.link);
	$effect(() => {
		link = data.link;
	});
	let post = $state(data.post);
	$effect(() => {
		post = data.post;
	});
	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});
	let b = $state(data.b);
	$effect(() => {
		b = data.b;
	});
	// Two parts of an object go to the same variable.
	const label = $derived(user.nickname ?? user.name);
	const title = $derived.by(() => {
		if (group.title) return group.title;
		return group.name;
	});
	const list = $derived([link.a, link.b]);
	// Two objects go to the same variable.
	const pair = $derived([a, b]);
</script>

<p>{label} {title} {list.length} {pair.length}</p>
{#each post.draft ? post.oldItems : post.items as item}
	<p>{item}</p>
{/each}
