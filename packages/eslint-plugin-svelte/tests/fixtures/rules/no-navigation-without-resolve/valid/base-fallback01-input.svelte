<script>
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';

	goto(base || '/');
	goto(base + '/about');
</script>
