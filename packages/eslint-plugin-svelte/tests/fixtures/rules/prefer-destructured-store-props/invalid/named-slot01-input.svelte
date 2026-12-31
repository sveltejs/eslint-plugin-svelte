<script>
	import Picker from './Picker.svelte';
	import { options, itemId } from './stores';
	const id = 'a';
	$: name = $options.name;
</script>

<Picker let:id let:name>
	<p slot="header">{$options[id]} {$options.name}</p>
	<svelte:fragment slot="footer">{$options[id]}</svelte:fragment>
	<Picker slot="picker" value={$options[id]}>{$options[id]}</Picker>
	{$options[id]}
	<p>{$options[id]}</p>
	<p slot="own" let:id>{$options[id]}</p>
</Picker>
{#each [1] as id}
	<Picker let:id>
		<p slot="header">{$options[id]}</p>
	</Picker>
{/each}
