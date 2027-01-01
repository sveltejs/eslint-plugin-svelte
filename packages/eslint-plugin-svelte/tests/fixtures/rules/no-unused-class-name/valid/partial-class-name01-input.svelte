<script>
	let { a, b } = $props();
</script>

<div class="a{b}">1</div>
<div class="{b}a">2</div>
<div class="{a}-{b}">3</div>
<div class="btn-{a}">4</div>
<div class="{a}-outline">5</div>
<div class="{a}{b}">6</div>
<div class="
	btn-{a}
	{b}-outline
">7</div>
