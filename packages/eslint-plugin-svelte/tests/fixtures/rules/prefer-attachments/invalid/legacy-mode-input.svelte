<script>
	import { foo } from './foo.js';
	export let value;
</script>

<div use:foo></div>
<div use:foo={value}></div>
