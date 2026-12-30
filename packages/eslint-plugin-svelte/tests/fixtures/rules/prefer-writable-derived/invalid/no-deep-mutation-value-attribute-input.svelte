<script>
	const { data } = $props();
	let jobs = $state(data.jobs);
	$effect(() => {
		jobs = data.jobs;
	});
	let disks = $state(data.disks);
	$effect(() => {
		disks = data.disks;
	});
	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	let item = $state(data.item);
	$effect(() => {
		item = data.item;
	});
	let choice = $state(data.choice);
	$effect(() => {
		choice = data.choice;
	});
	let tag = $state(data.tag);
	$effect(() => {
		tag = data.tag;
	});
	let group = $state();
</script>

{#each jobs as job}
	<progress value={job.progress} max="100"></progress>
{/each}
<meter value={disks.used}></meter>
<input type="hidden" name="id" value={user.id} />
<select value={item.size}><option value="s">S</option></select>
<textarea value={choice.text}></textarea>
<input type="radio" value="tag-{tag.id}" bind:group />
