<script>
	let { active } = $props();
	const namespace = 'ui';
	const block = namespace + '-card';
</script>

<div class={'foo bar'}>1</div>
<div class={`${block} ${block}--featured`}>2</div>
<div class={active ? 'base on' : 'base off'}>3</div>
<div class="btn {'btn-primary'}">4</div>
