<script>
  const suffix = "-primary";
</script>

{#each [1, 2] as item}
  <p class="btn{suffix}">{item}</p>
  <p class="btn">{item}</p>
{/each}

<style>
  .btn {
    color: red;
  }

  .btn-primary {
    color: red;
  }
</style>
