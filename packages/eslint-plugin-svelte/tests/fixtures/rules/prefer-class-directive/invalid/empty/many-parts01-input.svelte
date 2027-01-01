<script>
	export let active, label, icon, title, subtitle, badge, avatar, tooltip, shortcut, description;
</script>

<!-- Many adjacent parts: it must not take a long time -->
<button
	class="btn{label && ' has-label'}{icon && ' has-icon'}{title && ' has-title'}{subtitle &&
		' has-subtitle'}{badge && ' has-badge'}{avatar && ' has-avatar'}{tooltip &&
		' has-tooltip'}{shortcut && ' has-shortcut'}{description && ' has-description'} {active
		? 'active'
		: ''}">1</button
>
<!-- The parts can still give the class together: no fix -->
<button
	class="btn{label && ' has-label'}{icon && ' has-icon'}{title && ' has-title'}{badge &&
		' has-badge'}{avatar && ' act'}{tooltip && 'ive'} {active ? 'active' : ''}">2</button
>
<button
	class="btn {label && ''}{icon && ''}{title && ''}{badge && ''}{avatar && 'x'} {active
		? 'falseundefined'
		: ''}">3</button
>
