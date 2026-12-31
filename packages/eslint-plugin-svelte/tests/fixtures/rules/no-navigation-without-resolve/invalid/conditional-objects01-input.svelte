<script>
	import Icon from './Icon.svelte';
	import { t } from './i18n.js';

	let { active, name } = $props();
	const link = active ? { href: '/home' } : { href: '/home' };
	const fallback = link ?? { href: '/home' };
	const optional = active && { href: '/home' };
	const other = { href: active ? '/home' : '/home', icon: Icon, label: t('home') };
	const known = { home: '/home', about: '/home' };
	const links = [{ href: '/home', label: 'home' }, { href: '/home' }];
	function translate(key) {
		return key.toUpperCase();
	}
</script>

<a href={link.href}>Go</a>
<a href={fallback.href}>Go</a>
<a href={optional?.href}>Go</a>
<a href={other.href} onclick={() => translate(other.href)}>{translate(other.label)}</a>
<Icon icon={other.icon} />
{#each links as item (item.href)}
	<a href={item.href}>{translate(item.label ?? 'help')}{translate(item.label || active)}</a>
{/each}
<a href={known[name]}>Go</a>
