<script>
  export let status;
  export let show = true;
</script>

{#if show}
  <p class={"state-" + status}>{status}</p>
{/if}

<b id={`msg-${status}`}>{status}</b>

<style>
  .state-loading {
    color: red;
  }

  .state-error {
    color: red;
  }

  #msg-loading {
    color: red;
  }

  #msg-error {
    color: red;
  }
</style>
