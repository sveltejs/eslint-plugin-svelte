<script>
	import Picker from './Picker.svelte';
	import { options } from './stores';
</script>

<Picker let:id>
	{$options[id]}
	<p>{$options[id]}</p>
	<p slot="header" let:id>{$options[id]}</p>
</Picker>
<Picker let:id>
	<p slot="default">{$options[id]}</p>
</Picker>
<Picker>
	<!-- The variables of a component in a named slot are also defined in its own named slots -->
	<Picker slot="picker" let:id>
		<p slot="header">{$options[id]}</p>
	</Picker>
</Picker>
