/* Final form, refresh track: the same plugin, from the angle of finding what to fix
   (symptom to file, stage, checks, which file to open). The shared steps come from final-form.js through kit. */
window.Dive = window.Dive || {};
Dive.quizzes = Dive.quizzes || {};

Dive.quizzes.refresh = function (kit) {
  var data = Dive.content;
  var ui = Dive.ui;
  var scoring = Dive.scoring;
  var setFeedback = kit.setFeedback;
  var markField = kit.markField;
  var markResult = kit.markResult;
  var markStale = kit.markStale;
  var readTicks = kit.readTicks;
  var missingReporter = kit.missingReporter;
  var checkTickLimit = kit.checkTickLimit;
  var learnedFeedback = kit.learnedFeedback;
  var finishCheck = kit.finishCheck;
  var checksFeedback = kit.checksFeedback;
  var markChecks = kit.markChecks;
  var clearMarksOnChange = kit.clearMarksOnChange;

  var cfg = data.refreshForm;
  var match = Dive.matchGame.create(document.getElementById("r-match-game"), {
    isLocked: kit.isLocked,
    items: cfg.match.items.map(function (item) {
      return { id: item.id, answer: item.answer, prompt: ui.codeify(item.prompt), short: "<span class=\"match__symptom fw-semibold\">" + ui.codeify(item.prompt) + "</span>", plain: item.prompt, why: item.why };
    }),
    options: cfg.match.order.map(function (id) {
      var name = ui.byId(data.files, id).name;
      return { id: id, label: ui.fileName(name), quoted: name };
    }),
    promptClass: "match__file--symptom",
    progress: "תקלה",
    complete: "לכל התקלות נבחר קובץ. אפשר להמשיך לשאלה הבאה.",
    allRight: "לכל חמש התקלות מצאתם את הקובץ הנכון.",
    someRight: "תקלות קיבלו את הקובץ הנכון. הנה פירוט לכל תקלה:",
    but: "אבל כאן כדאי לבדוק את",
    onChange: function () { markStale("r-match"); }
  });

  function labelFor(key) {
    return document.querySelector('label[for="r-check-' + key + '"]');
  }

  function pickedValue() {
    var chosen = document.querySelector('input[name="r-pick"]:checked');
    return chosen ? chosen.value : "";
  }

  function check() {
    var stage = document.getElementById("r-stage");
    var picked = readTicks("r-check-", cfg.checks);
    var pick = pickedValue();
    var results = {
      match: scoring.scoreMatch(match.pairs(), cfg.match.items),
      stage: scoring.scoreFirstStep(stage.value, cfg.stage.right),
      checks: scoring.scoreChecks(picked, cfg.checks),
      pick: scoring.scorePick(pick, cfg.pick.right)
    };

    var problems = [];
    var missing = missingReporter(results, problems);
    missing("match", "r-match", results.match.remaining === 1 ? "נותרה תקלה אחת בלי קובץ." : "נותרו " + results.match.remaining + " תקלות בלי קובץ.", match.firstButton());
    missing("stage", "r-stage", "בחרו שלב.", stage);
    missing("checks", "r-checks", "סמנו לפחות אפשרות אחת.", document.getElementById("r-check-skillspot"));
    checkTickLimit(picked, cfg.checksMax, "r-checks", cfg.checksTooMany, document.getElementById("r-check-skillspot"), problems);
    missing("pick", "r-pick", "בחרו קובץ אחד.", document.getElementById("r-pick-skillfile"));
    learnedFeedback("r-learned", "fb-r-learned");
    markField(stage, results.stage.status === "missing");

    finishCheck(results, problems, { pairs: Object.assign({}, match.pairs()), stage: stage.value, picked: picked, pick: pick }, function () {
      setFeedback("r-match", results.match.status, match.feedback(results.match));
      setFeedback("r-stage", results.stage.status, cfg.stage.feedback[results.stage.value]);
      markResult(stage, results.stage.status);
      setFeedback("r-checks", results.checks.status, checksFeedback(results.checks, picked, cfg.checks, labelFor));
      markChecks("[data-r-check]", "data-r-check", picked, cfg.checks);
      document.querySelectorAll("[data-r-pick]").forEach(function (row) {
        var chosen = row.getAttribute("data-r-pick") === pick;
        row.classList.toggle("is-right", chosen && results.pick.status === "ok");
        row.classList.toggle("is-wrong", chosen && results.pick.status !== "ok");
      });
      setFeedback("r-pick", results.pick.status, ui.codeify(cfg.pick.feedback[pick]) + '<p class="feedback__link">' + ui.codeify(cfg.pick.link) + "</p>");
    });
  }

  function listen() {
    document.getElementById("r-stage").addEventListener("change", function () { markResult(this, null); markStale("r-stage"); });
    clearMarksOnChange("[data-r-check] input", "[data-r-check]", "r-checks");
    clearMarksOnChange('input[name="r-pick"]', "[data-r-pick]", "r-pick");
  }

  return {
    learnedId: "r-learned",
    learnedFb: "fb-r-learned",
    match: match,
    check: check,
    listen: listen,
    reset: function () {
      match.reset();
      document.querySelectorAll("[data-r-check], [data-r-pick]").forEach(function (row) { row.classList.remove("is-right", "is-wrong"); });
      markField(document.getElementById("r-stage"), false);
      markResult(document.getElementById("r-stage"), null);
    },
    links: function (result, wreckScore) {
      var links = [];
      if (wreckScore < 6 || result.results.pick.status !== "ok" || result.results.match.status !== "ok") {
        links.push('<a href="#wreck">בדיקת הסידור</a>');
      }
      if (result.results.stage.status !== "ok" || result.results.checks.status !== "ok") {
        links.push('<a href="#checks">בדיקת הנתיבים והתוצר</a>');
      }
      return links;
    }
  };
};
