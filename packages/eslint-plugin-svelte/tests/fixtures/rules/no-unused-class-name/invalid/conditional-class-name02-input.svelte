<script>
	let { active } = $props();
</script>

<!-- The right side is never used. -->
<button class="btn{' large' || '-small'}">1</button>
<button class="btn{'' ?? '-small'}">2</button>
<button class="btn{(active ? ' on' : ' off') || '-small'}">3</button>
<!-- The right side may be used. -->
<button class="btn{'' || '-small'}">4</button>
<button class="btn{null ?? '-small'}">5</button>
<button class="btn{active || ' on'}">6</button>
