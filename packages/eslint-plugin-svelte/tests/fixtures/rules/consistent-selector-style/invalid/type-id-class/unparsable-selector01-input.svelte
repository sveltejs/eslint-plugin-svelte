<a class="link">Click me!</a>

<b class="bold">Text</b>

<!-- Selectors that can't be parsed are skipped. The others are still checked. -->
<style>
  .link <!-- .bold --> {
    color: red;
  }

  @media (min-width: 100px) {
    <!-- a comment --> .link {
      color: red;
    }
  }

  .bold {
    color: red;
  }
</style>
