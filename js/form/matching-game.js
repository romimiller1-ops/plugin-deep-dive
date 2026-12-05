/* Matching game: question 1 of the final form in both tracks. Each file (or symptom) is matched to one role;
   a chosen pair can be changed, and after the check every pair gets its own feedback line. */
window.Dive = window.Dive || {};

Dive.matchGame = (function () {
  var ui = Dive.ui;

  /* cfg: items [{ id, answer, prompt (html), short, plain, why }], options [{ id, label (html), quoted }],
     texts (progress, complete, allRight, someRight, but), onChange(), and isLocked() (true once the form is submitted). */
  function create(root, cfg) {
    var pairs = {};
    var activeId = null;

    function option(id) {
      return ui.byId(cfg.options, id);
    }

    function nextItem() {
      var open = cfg.items.filter(function (item) { return !pairs[item.id]; })[0];
      return open ? open.id : null;
    }

    function render() {
      var total = cfg.items.length;
      var done = Object.keys(pairs).length;
      var current = activeId || nextItem();
      var html = "";

      if (current) {
        var item = ui.byId(cfg.items, current);
        var used = Object.keys(pairs).map(function (key) { return pairs[key]; });
        var buttons = cfg.options.filter(function (opt) { return used.indexOf(opt.id) === -1; }).map(function (opt) {
          return '<button type="button" class="btn option-btn match-role" data-role="' + opt.id + '">' + opt.label + "</button>";
        }).join("");
        html += '<p class="match__progress mb-1 fw-semibold">' + cfg.progress + " " + (done + 1) + " מתוך " + total + "</p>" +
          '<p class="match__file fw-bold' + (cfg.promptClass ? " " + cfg.promptClass : "") + '">' + item.prompt + "</p>" +
          '<div class="match__roles d-grid gap-2">' + buttons + "</div>";
      } else {
        html += '<p class="match__progress mb-1 fw-semibold" tabindex="-1" data-match-complete>' + cfg.complete + "</p>";
      }

      if (done) {
        html += '<ul class="match__done list-unstyled">' + cfg.items.filter(function (item) { return pairs[item.id]; }).map(function (item) {
          return "<li>" + item.short + "<span>" + option(pairs[item.id]).label + "</span>" +
            '<button type="button" class="btn btn-outline-dark match-edit" data-edit="' + item.id + '">שינוי<span class="visually-hidden"> של ' + item.plain + "</span></button></li>";
        }).join("") + "</ul>";
      }

      root.innerHTML = html;
      root.dataset.current = current || "";
    }

    function focus() {
      var target = root.querySelector(".match-role") || root.querySelector("[data-match-complete]");
      if (target) {
        target.focus();
      }
    }

    root.addEventListener("click", function (event) {
      if (cfg.isLocked()) {
        return;
      }
      var roleButton = event.target.closest("[data-role]");
      var editButton = event.target.closest("[data-edit]");
      if (roleButton) {
        pairs[root.dataset.current] = roleButton.dataset.role;
        activeId = null;
        cfg.onChange();
        render();
        focus();
        ui.announce("הותאם. " + Object.keys(pairs).length + " מתוך " + cfg.items.length + ".");
      } else if (editButton) {
        delete pairs[editButton.dataset.edit];
        activeId = editButton.dataset.edit;
        cfg.onChange();
        render();
        focus();
      }
    });

    /* One line per item: what was chosen, whether it fits, and why. */
    function feedback(result) {
      var head = result.status === "ok"
        ? cfg.allRight
        : result.right + " מתוך " + cfg.items.length + " " + cfg.someRight;
      var items = cfg.items.map(function (item) {
        var chosen = option(pairs[item.id]);
        var correct = pairs[item.id] === item.answer;
        var body = correct
          ? "בחרתם " + chosen.quoted + ". " + item.why
          : "בחרתם " + chosen.quoted + ", " + cfg.but + " " + option(item.answer).quoted + ". " + item.why;
        return '<li class="' + (correct ? "is-right" : "is-wrong") + '">' + ui.status(correct ? "ok" : "bad") + " " + item.short +
          " <span>" + ui.codeify(body) + "</span></li>";
      }).join("");
      return "<span>" + head + '</span><ul class="feedback__list d-grid">' + items + "</ul>";
    }

    return {
      render: render,
      pairs: function () { return pairs; },
      firstButton: function () { return root.querySelector(".match-role"); },
      feedback: feedback,
      reset: function () {
        pairs = {};
        activeId = null;
        render();
      }
    };
  }

  return { create: create };
})();
