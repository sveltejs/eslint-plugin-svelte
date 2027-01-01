<svelte:options runes />

<script>
	import * as editor from './editor.js';
</script>

<button use:$editor.tooltip>Save</button>
