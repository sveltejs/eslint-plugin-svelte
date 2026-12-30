<script>
	let { active } = $props();
</script>

<div class={{ 'sm\\:block': active }}>a</div>
<div class={{ 'w-1\\x2': active }}>a</div>
<div class={{ 'foo\\': active }}>a</div>
<div class={{ true: true }}>a</div>
<div class={{ false: false }}>a</div>
<div class={{ null: null }}>a</div>
<div class={{ active }}>a</div>
