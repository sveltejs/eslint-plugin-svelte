<script>
	const tests = [
		{ name: 'Test' },
		{ name: 'Test', disambiguation: '2' }
	];
	let cond = true;
</script>

<ul>
	{#each tests as test}
		<li>
			Test <a href="https://example.com/">
				{test.name}{#if test.disambiguation}
					{' '}<span style:color="gray">({test.disambiguation})</span>
				{/if}
			</a> Test
		</li>
	{/each}
</ul>

{#if cond}
	{' '}<span>a</span>
{:else}
	{" "}<span>b</span>
{/if}

<p>{' '}hello{` `}world{'  '}</p>
