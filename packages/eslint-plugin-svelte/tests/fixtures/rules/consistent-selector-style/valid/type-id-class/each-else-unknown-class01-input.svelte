<script>
  export let items = [];
  export let status;
</script>

{#each items as item}
  <div>{item}</div>
{:else}
  <p class={"state-" + status}>{status}</p>
{/each}

<style>
  .state-loading {
    color: gray;
  }

  .state-error {
    color: red;
  }
</style>
