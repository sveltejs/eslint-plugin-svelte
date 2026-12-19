<script>
	import { foo } from './foo.js';
	let { value } = $props();
</script>

<div use:foo={/* comment */ value}></div>
