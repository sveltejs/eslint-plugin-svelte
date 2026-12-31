<script module>
	import { fromAction } from 'svelte/attachments';
	import { tooltip } from './tooltip.js';
</script>

<script src="./main.js"></script>

<button use:tooltip>Save</button>
