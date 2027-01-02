<script>
	import { derived } from './store.js';

	let title = $derived('title');
	let getter = $derived(() => 1);
</script>

{title}{getter}{$derived('title')}
