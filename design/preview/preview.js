// Preview only: theme toggle, token value labels, simple tab state.
(function () {
  var root = document.documentElement;
  var buttons = document.querySelectorAll("[data-set-theme]");

  function updateTokenLabels() {
    var styles = getComputedStyle(root);
    document.querySelectorAll("[data-token]").forEach(function (el) {
      var value = styles.getPropertyValue(el.getAttribute("data-token")).trim();
      el.textContent = value.toUpperCase();
    });
  }

  function setTheme(theme) {
    root.setAttribute("data-theme", theme);
    buttons.forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-theme") === theme));
    });
    updateTokenLabels();
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      setTheme(b.getAttribute("data-set-theme"));
    });
  });

  // Underline tabs: move selection inside each tablist.
  document.querySelectorAll('[role="tablist"]').forEach(function (list) {
    list.addEventListener("click", function (event) {
      var tab = event.target.closest('[role="tab"]');
      if (!tab) return;
      list.querySelectorAll('[role="tab"]').forEach(function (t) {
        t.setAttribute("aria-selected", String(t === tab));
      });
    });
  });

  // Button groups: move pressed state.
  document.querySelectorAll(".ln-btn-group").forEach(function (group) {
    group.addEventListener("click", function (event) {
      var btn = event.target.closest("button");
      if (!btn) return;
      group.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b === btn));
      });
    });
  });

  updateTokenLabels();
})();
