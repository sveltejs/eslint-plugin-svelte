<script>
	import { check } from './check.js';
	let active = $state(false);
</script>

<div class:active class:featured={await check()}></div>
<div class={await check()} class:active></div>
