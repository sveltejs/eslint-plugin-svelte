<script>
	export let c = true;
</script>

<!-- A JavaScript comment also disables a part of the attribute: no fix -->
<div style="
	color: red;
	{c /* eslint-disable-line */ ? 'width: 1px' : ''}
">1</div>
