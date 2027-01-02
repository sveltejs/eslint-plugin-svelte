<script>
	import { getContext } from './context.js';

	function setContext() {}

	setContext('user', 1);
	const user = getContext('user');
</script>

{user}
