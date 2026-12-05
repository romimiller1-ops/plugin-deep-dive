/* Final form, first track: the original five questions (matching game, first step, checks, count, one thing learned).
   Builds the questions and their check; the shared steps come from final-form.js through kit. */
window.Dive = window.Dive || {};
Dive.quizzes = Dive.quizzes || {};

Dive.quizzes.first = function (kit) {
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

  var ROLE_ORDER = ["template", "readme", "output", "manifest", "skillfile"];
  var match = Dive.matchGame.create(document.getElementById("match-game"), {
    isLocked: kit.isLocked,
    items: data.form.matchRoles.map(function (item) {
      var name = ui.byId(data.files, item.file).name;
      return { id: item.file, answer: item.file, prompt: ui.fileName(name), short: ui.fileName(name), plain: name, why: item.why };
    }),
    options: ROLE_ORDER.map(function (id) {
      var role = ui.byId(data.form.matchRoles.map(function (item) { return { id: item.file, role: item.role }; }), id).role;
      return { id: id, label: role, quoted: "״" + role + "״" };
    }),
    progress: "קובץ",
    complete: "כל הקבצים הותאמו. אפשר להמשיך לשאלה הבאה.",
    allRight: "כל חמשת הקבצים הותאמו לתפקיד שלהם.",
    someRight: "קבצים הותאמו לתפקיד שלהם. הנה פירוט לכל קובץ:",
    but: "אבל התפקיד שלו הוא",
    onChange: function () { markStale("match"); }
  });

  function labelFor(key) {
    return document.querySelector('label[for="q-check-' + key + '"]');
  }

  /* Every number gets an answer that explains it; large counts are possible in other plugins, not in ours. */
  function countFeedback(result) {
    var text = data.form.count.feedback;
    var value = result.value;
    var answer;
    if (result.status === "ok") {
      answer = text.right;
    } else if (value === 3) {
      answer = text.three;
    } else if (value === 1) {
      answer = text.one;
    } else if (value === 0) {
      answer = text.zero;
    } else {
      answer = "כתבתם " + value + ". " + (value >= 10 ? text.many : text.few);
    }
    return answer + '<p class="feedback__link">' + data.form.count.link + "</p>";
  }

  function check() {
    var step = document.getElementById("q-first");
    var count = document.getElementById("q-count");
    var picked = readTicks("q-check-", data.form.checks);
    var results = {
      match: scoring.scoreMatch(match.pairs()),
      first: scoring.scoreFirstStep(step.value),
      checks: scoring.scoreChecks(picked),
      count: scoring.scoreCount(count.value, count.validity.badInput)
    };

    var problems = [];
    var missing = missingReporter(results, problems);
    missing("match", "match", results.match.remaining === 1 ? "נותר קובץ אחד בלי תפקיד." : "נותרו " + results.match.remaining + " קבצים בלי תפקיד.", match.firstButton());
    missing("first", "first", "בחרו פעולה.", step);
    missing("checks", "checks", "סמנו לפחות אפשרות אחת.", document.getElementById("q-check-grounded"));
    checkTickLimit(picked, data.form.checksMax, "checks", data.form.checksTooMany, document.getElementById("q-check-grounded"), problems);
    missing("count", "count", "כתבו מספר.", count);
    if (results.count.status === "invalid") {
      setFeedback("count", "invalid", data.form.count.feedback[results.count.reason]);
      problems.push({ element: count, kind: "invalid" });
    }
    learnedFeedback("q-learned", "fb-learned");
    markField(step, results.first.status === "missing");
    markField(count, results.count.status === "missing" || results.count.status === "invalid");

    finishCheck(results, problems, { pairs: Object.assign({}, match.pairs()), first: step.value, picked: picked, count: count.value }, function () {
      setFeedback("match", results.match.status, match.feedback(results.match));
      setFeedback("first", results.first.status, data.form.firstStep.feedback[results.first.value]);
      markResult(step, results.first.status);
      markResult(count, results.count.status);
      setFeedback("checks", results.checks.status, checksFeedback(results.checks, picked, data.form.checks, labelFor));
      markChecks("[data-check]", "data-check", picked, data.form.checks);
      setFeedback("count", results.count.status, countFeedback(results.count));
    });
  }

  function listen() {
    document.getElementById("q-first").addEventListener("change", function () { markResult(this, null); markStale("first"); });
    document.getElementById("q-count").addEventListener("input", function () { markResult(this, null); markStale("count"); });
    clearMarksOnChange("[data-check] input", "[data-check]", "checks");
  }

  return {
    learnedId: "q-learned",
    learnedFb: "fb-learned",
    match: match,
    check: check,
    listen: listen,
    reset: function () {
      match.reset();
      document.querySelectorAll("[data-check]").forEach(function (row) { row.classList.remove("is-right", "is-wrong"); });
      markField(document.getElementById("q-first"), false);
      markField(document.getElementById("q-count"), false);
      markResult(document.getElementById("q-first"), null);
      markResult(document.getElementById("q-count"), null);
    },
    /* Where to go back to after a check that was not perfect. */
    links: function (result, wreckScore) {
      var links = [];
      if (wreckScore < 6 || result.results.count.status !== "ok") {
        links.push('<a href="#dive">מבנה התיקיות</a>');
      }
      if (result.results.first.status !== "ok" || result.results.checks.status !== "ok") {
        links.push('<a href="#ascent">שלבי הפיתוח</a>');
      }
      return links;
    }
  };
};
