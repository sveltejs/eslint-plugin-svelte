<svelte:component this={Foo}>
  {#snippet children()}
    Hello
  {/snippet}
</svelte:component>

{#if false}
  <svelte:self>
    {#snippet children()}
      Hello
    {/snippet}
  </svelte:self>
{/if}
