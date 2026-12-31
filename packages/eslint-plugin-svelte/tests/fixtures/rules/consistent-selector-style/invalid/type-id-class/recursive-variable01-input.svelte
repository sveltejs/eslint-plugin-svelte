<script>
  const loop = () => loop;
  const first = "first " + second;
  const second = "second " + first;
</script>

{#each [1, 2] as item}
  <i class={"loop " + loop + " " + first}>{item}</i>
{/each}

<style>
  .loop {
    color: red;
  }

  .first {
    color: red;
  }

  .second {
    color: red;
  }

  .other {
    color: red;
  }
</style>
