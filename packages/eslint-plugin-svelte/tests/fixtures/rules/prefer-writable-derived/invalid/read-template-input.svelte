<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let model = $state(data.model);
	$effect(() => {
		model = data.model;
	});
	const { user, rows, Icon, tag, color } = $derived(model);
</script>

<p title={user.name} class={{ active: user.active }} style:color {...user.attrs}>{user.name}</p>
{#if user}{user.name}{/if}
{#each rows as { id, name }, i (id)}{i}{name}{/each}
{#each Object.entries(rows) as [key, row]}{key}{row.name}{/each}
{#await user then { name }}{name}{/await}
<Icon />
<svelte:element this={tag} />
<Child empty={!rows} many={rows.length > 1} --color={color}>{user.name}</Child>
<select>
	{#each rows as row, i}<option value={i}>{row.name}</option>{/each}
</select>
<input type="radio" value="a" bind:group={model} />
<button onclick={() => (model = data.initial)}>Reset</button>
