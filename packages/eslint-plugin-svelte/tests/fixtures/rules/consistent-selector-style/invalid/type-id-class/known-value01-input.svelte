<script>
  const variant = "primary";
  const id = "message";
</script>

{#each [1, 2] as item}
  <p class={`btn btn-${variant}`}>{item}</p>
{/each}

<b class="end{variant}" {id}>Text</b>

<style>
  .btn-primary {
    color: red;
  }

  .endprimary {
    color: red;
  }

  #message {
    color: red;
  }
</style>
