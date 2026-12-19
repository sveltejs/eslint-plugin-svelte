<script>
	import { foo, actions } from './foo.js';
	import { fromAction } from 'svelte/attachments';
	let { value } = $props();
</script>

<div {@attach fromAction(foo)}></div>
<div class="a" use:foo={value} id="b"></div>
<div use:actions.bar={{ value }}></div>
<div use:foo={(value, 1)}></div>
<div use:foo="{value}" use:actions.bar></div>
