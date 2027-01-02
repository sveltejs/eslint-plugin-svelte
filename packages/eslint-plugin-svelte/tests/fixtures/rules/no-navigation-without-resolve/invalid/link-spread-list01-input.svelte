<script>
	const links = [
		{ id: 0, a: { title: '0' }, b: { lang: 'en' }, c: { tabindex: 0 } },
		{ id: 1, a: { title: '1' }, b: { lang: 'en' }, c: { tabindex: 1 } },
		{ id: 2, a: { title: '2' }, b: { lang: 'en' }, c: { tabindex: 2 } },
		{ id: 3, a: { title: '3' }, b: { lang: 'en' }, c: { tabindex: 3 } },
		{ id: 4, a: { title: '4' }, b: { lang: 'en' }, c: { tabindex: 4 } },
		{ id: 5, a: { title: '5' }, b: { lang: 'en' }, c: { tabindex: 5 } },
		{ id: 6, a: { title: '6' }, b: { lang: 'en' }, c: { tabindex: 6 } },
		{ id: 7, a: { title: '7' }, b: { lang: 'en' }, c: { tabindex: 7 } },
		{ id: 8, a: { title: '8' }, b: { lang: 'en' }, c: { tabindex: 8 } },
		{ id: 9, a: { title: '9' }, b: { lang: 'en' }, c: { tabindex: 9 } },
		{ id: 10, a: { title: '10' }, b: { lang: 'en' }, c: { tabindex: 10 } },
		{ id: 11, a: { title: '11' }, b: { lang: 'en' }, c: { tabindex: 11 } },
		{ id: 12, a: { title: '12' }, b: { lang: 'en' }, c: { tabindex: 12 } },
		{ id: 13, a: { title: '13' }, b: { lang: 'en' }, c: { tabindex: 13 } },
		{ id: 14, a: { title: '14' }, b: { lang: 'en' }, c: { tabindex: 14 } },
		{ id: 15, a: { title: '15' }, b: { lang: 'en' }, c: { tabindex: 15 } },
		{ id: 16, a: { title: '16' }, b: { lang: 'en' }, c: { tabindex: 16 } },
		{ id: 17, a: { title: '17' }, b: { lang: 'en' }, c: { tabindex: 17 } },
		{ id: 18, a: { title: '18' }, b: { lang: 'en' }, c: { tabindex: 18 } },
		{ id: 19, a: { title: '19' }, b: { lang: 'en' }, c: { tabindex: 19 } }
	];
</script>

{#each links as link (link.id)}
	<a
		href="/pages/{link.id}"
		{...link.a}
		{...link.b}
		{...link.c}
		{...link.a}
		{...link.b}
		{...link.c}
	>
		Page
	</a>
{/each}
