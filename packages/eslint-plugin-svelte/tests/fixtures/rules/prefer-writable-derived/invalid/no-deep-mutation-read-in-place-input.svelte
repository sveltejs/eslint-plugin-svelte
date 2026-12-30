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
	let theme = $state(data.theme);
	$effect(() => {
		theme = data.theme;
	});
	let state = $state(data.state);
	$effect(() => {
		state = data.state;
	});
	let item = $state(data.item);
	$effect(() => {
		item = data.item;
	});
	let date = $state(data.date);
	$effect(() => {
		date = data.date;
	});
	let path = $state(data.path);
	$effect(() => {
		path = data.path;
	});
	let attrs = $state(data.attrs);
	$effect(() => {
		attrs = data.attrs;
	});
	let scores = $state(data.scores);
	$effect(() => {
		scores = data.scores;
	});
	const body = $derived(JSON.stringify({ name: post.name, tags: [post.tags] }));
	const { [item.key]: selected } = data;
	const load = () => import(path.file);
	const year = $derived(new Date(date.value).getFullYear());
	const max = $derived(Math.max(...scores.map((score) => score.value)));
</script>

<pre>{JSON.stringify(user, undefined, 2)}{body}{selected}{year}{max}</pre>
<div class={{ [theme.color]: true }}></div>
<div class={['a', { active: state.active }]}></div>
<button {...attrs.button} onclick={load}>load</button>
