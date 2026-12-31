<script>
  export let items = [];
</script>

{#each items as item}
  <div>{item}</div>
{:else}
  <p class={"empty notice"}>No results</p>
{/each}

<style>
  .empty {
    color: red;
  }

  .notice {
    color: red;
  }
</style>
