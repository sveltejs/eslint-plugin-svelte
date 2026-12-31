<script>
  export let items;
  export let status;
</script>

{#each items as item}
  <div>{item}</div>
{:else}
  <p class={"state-" + status}>{status}</p>
  <b id={`msg-${status}`}>{status}</b>
{/each}

<style>
  .state-loading {
    color: gray;
  }

  .state-error {
    color: red;
  }

  #msg-loading {
    color: gray;
  }

  #msg-error {
    color: red;
  }
</style>
