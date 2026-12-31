<script>
  const name = "btn";
  const base = name;
  const all = `${base} ${base}--primary ` + base + "--large";
</script>

<!-- Every use of a variable has the same text -->
{#each [1, 2] as item}
  <p class={`${base} ${base}--primary`}>{item}</p>
  <b class={all + " " + all}>{item}</b>
  <i class={`${name}-icon ${base}-icon`}>{item}</i>
{/each}

<style>
  .btn {
    color: red;
  }

  .btn--primary {
    color: red;
  }

  .btn--large {
    color: red;
  }

  .btn-icon {
    color: red;
  }
</style>
