<script>
	import { foo, actions } from './foo.js';
	let { value } = $props();
</script>

<div use:foo></div>
<div class="a" use:foo={value} id="b"></div>
<div use:actions.bar={{ value }}></div>
<div use:foo={(value, 1)}></div>
<div use:foo="{value}" use:actions.bar></div>
