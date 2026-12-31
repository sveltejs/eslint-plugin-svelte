<script lang="ts">
	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: any } = $props();

	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	const label = $derived((() => user.name)());

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const selected = (index: number) => a[index];
	const first = $derived(selected(0));
</script>

{label}
{selected(1)?.name}
{first.name}
