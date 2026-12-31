<script>
	let { selected } = $props();
	const suffix = 'large';
</script>

<button class="btn{` state-${selected}`}">1</button>
<button class="{`state-${selected} `}btn">2</button>
<button class="btn{selected ? ' on' : ' off'}">3</button>
<button class="btn-{suffix}">4</button>
<button class="btn{selected ? ' on' : ''}">5</button>
<button class={suffix}>6</button>
