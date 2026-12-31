<script>
	import { writable } from 'svelte/store';
	import Picker from './Picker.svelte';
	const options = writable({ a: 'Apple', b: 'Berry' });
	const id = 'a';
</script>

<Picker selected={$options[id]} let:id>
	{$options[id]}
</Picker>
<svelte:component this={Picker} selected={$options[id]} let:id>
	{$options[id]}
	<Picker selected={$options[id]} let:id />
</svelte:component>
<Picker>
	<Picker slot="item" selected={$options[id]} let:id />
	<p slot="other" class={$options[id]} let:id>{$options[id]}</p>
</Picker>
{#each ['a'] as id}
	<Picker selected={$options[id]} let:id />
{/each}
