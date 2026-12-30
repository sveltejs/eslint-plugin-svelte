<script>
	import { decorate } from './decorate.js';
	let { active } = $props();
</script>

<div class="card" class:active {@attach decorate}></div>
