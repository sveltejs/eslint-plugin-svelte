<script>
	import { createContext } from 'svelte';

	const [getUser, setUser] = createContext();
	setUser({ name: 'Svelte' });
	const user = getUser();
</script>

{user.name}
