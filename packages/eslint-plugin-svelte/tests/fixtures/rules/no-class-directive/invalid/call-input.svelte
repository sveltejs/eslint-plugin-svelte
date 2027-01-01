<script>
	let { active, extra } = $props();
	const expired = () => Date.now() > 0;
</script>

<button class:active class:expired={expired()}>No suggestion</button>
<button class:active class:expired={extra ?? !expired()}>No suggestion</button>
<button class={expired() ? 'a' : 'b'} class:active>No suggestion</button>
<button class="btn {extra}" class:expired={expired()}>No suggestion</button>
<button class:active class:expired={new Set(extra).size}>No suggestion</button>
<button class:active class:expired={String.raw`${extra}`}>No suggestion</button>
<button class:expired={expired()}>Suggestion</button>
<button class="btn" class:expired={expired()}>Suggestion</button>
<button class:active class:extra>Suggestion</button>
