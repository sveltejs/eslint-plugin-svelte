<script>
	import { getContext } from 'svelte';

	const stop = () => getContext('stop'); // error
	function start() {
		this.addEventListener('pointerup', stop);
	}
	function move() {
		const target = this;
		const listen = () => target.addEventListener('pointermove', () => getContext('move')); // error
		listen();
	}
</script>

<button on:pointerdown={start} on:pointerup={move}>Start</button>
<button
	on:click={function () {
		this.addEventListener('pointerup', () => getContext('inline')()); // error
	}}>Click</button
>
