<script>
  export let Wrapper;
  export let items = [];
  const name = "notice";
</script>

<!-- How often it is rendered does not matter for a type selector -->
<svelte:component this={Wrapper}>
  <p class={name}>Notice</p>
</svelte:component>
{#each items as item}
  <b class={"item " + name + "-item"}>{item}</b>
{/each}

<style>
  .notice {
    color: red;
  }

  .item {
    color: red;
  }

  .notice-item {
    color: red;
  }
</style>
