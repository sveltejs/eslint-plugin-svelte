<script>
	import { resolve } from '$app/paths';
	import Icon from './Icon.svelte';
	import { t } from './i18n.js';

	let { active } = $props();
	const link = active ? { href: resolve('/home') } : { href: resolve('/home') };
	const fallback = link ?? { href: resolve('/home') };
	const optional = active && { href: resolve('/home') };
	const other = {
		href: active ? resolve('/home') : resolve('/home'),
		icon: Icon,
		label: t('home')
	};
	const links = [{ href: resolve('/home'), label: 'home' }, { href: resolve('/home') }];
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
