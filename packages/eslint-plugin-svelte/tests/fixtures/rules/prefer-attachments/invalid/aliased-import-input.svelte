<script>
	import { fromAction as toAttachment } from 'svelte/attachments';
	import { foo } from './foo.js';
</script>

<div use:foo {@attach toAttachment(foo)}></div>
