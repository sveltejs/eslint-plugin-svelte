<script>
	import { fromAction } from 'svelte/attachments';
	import { foo } from './foo.js';
</script>

<div {@attach fromAction(foo)} {@attach () => {}}></div>
