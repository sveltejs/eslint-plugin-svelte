<div>
  {#snippet children()}
    Hello
  {/snippet}
  {@render children()}
</div>

<svelte:boundary>
  {#snippet children()}
    Hello
  {/snippet}
</svelte:boundary>
