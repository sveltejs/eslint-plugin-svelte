<script>
  export let items;
  export let status = "loading";
  const base = "notice";
</script>

{#each items as item}
  <div>{item}</div>
{:else}
  <p class={`notice state-${status}`}>{status}</p>
  <b class="{base} text-{status} end">{status}</b>
  <i class={"icon " + status}>{status}</i>
{/each}

<style>
  .state-loading {
    color: gray;
  }

  .state-error {
    color: red;
  }

  .text-error {
    color: red;
  }
</style>
