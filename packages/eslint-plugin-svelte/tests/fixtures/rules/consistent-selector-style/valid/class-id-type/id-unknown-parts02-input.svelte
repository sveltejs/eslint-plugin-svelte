<script>
  export let prefix;
  export let name;
</script>

<!-- The ID can come from another place -->
<p id="{prefix}{name}">Text</p>

<style>
  #external {
    color: red;
  }
</style>
