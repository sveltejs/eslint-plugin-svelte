<script>
	import { decorate } from './decorate.js';
	let { active } = $props();
</script>

<div class:active use:decorate></div>
<div class:active CLASS="card"></div>
<div class="active&nbsp;card" class:active></div>
