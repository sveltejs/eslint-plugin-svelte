<script lang="ts">
	interface Row {
		id: string;
		name: string;
		done: boolean;
	}

	const { data }: { data: { rows: Row[]; form: { name: string } } } = $props();

	let form = $state(data.form);
	$effect(() => {
		form = data.form;
	});
	function rename(name: string) {
		form = { ...form, name };
	}

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	function toggle(id: string) {
		a = a.map((row) => (row.id === id ? { ...row, done: !row.done } : row));
	}

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const options = $derived(b.map((row) => ({ label: row.name, value: row.id })));

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	$effect(() => localStorage.setItem('first', c[0].name));
</script>

<button onclick={() => rename('')}>{form.name}</button>
{#each a as row}{row.name}{/each}
<button onclick={() => toggle('a')}>Toggle</button>
{#each options as option}{option.label}{/each}
