<script>
  export let items;
  export let status;
  $: id = "msg-" + status;
</script>

{#each items as item}
  <div>{item}</div>
{:else}
  <p {id}>{status}</p>
{/each}

<style>
  #msg-loading {
    color: gray;
  }

  #msg-error {
    color: red;
  }
</style>
