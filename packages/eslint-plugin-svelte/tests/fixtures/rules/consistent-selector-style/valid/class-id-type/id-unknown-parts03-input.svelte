<script>
  export let prefix;
  export let name;
</script>

<!-- The ID can come from another place -->
<p {...$$restProps} id={`${prefix}-${name}`} {...name}>Text</p>
<b id={`${prefix}${name}`}>Text</b>

<style>
  #external {
    color: red;
  }
</style>
