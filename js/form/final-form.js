/* Final form: the engine both tracks share - feedback, the check, the submit and its confirmation.
   Each track has its own five questions (quiz-first.js: the original set; quiz-refresh.js: "plugin checker"
   questions about the same example); the matching game is in matching-game.js. */
window.Dive = window.Dive || {};

Dive.logbook = (function () {
  var data = Dive.content;
  var ui = Dive.ui;
  var scoring = Dive.scoring;
  var state = Dive.state.form;

  var submitted = false;
  var form, summary, submitButton, submitStatus, retryButton, confirmModal;
  var quizzes = {};

  var track = Dive.progress.track;
  var percent = Dive.progress.formPercent;

  function quiz() {
    return quizzes[track()];
  }

  /* ---------- Shared helpers ---------- */
  function setFeedback(id, kind, html) {
    var box = document.getElementById("fb-" + id);
    box.classList.remove("is-stale");
    box.innerHTML = kind ? ui.status(kind) + ' <div class="feedback__body">' + html + "</div>" : "";
  }

  function markField(element, invalid) {
    if (!element) {
      return;
    }
    element.classList.toggle("is-invalid", invalid);
    if (invalid) {
      element.setAttribute("aria-invalid", "true");
    } else {
      element.removeAttribute("aria-invalid");
    }
  }

  /* A right answer in a dropdown or number field turns the field green, like the other questions.
     A wrong one keeps the field as it is: the feedback under it says what to fix. */
  function markCorrect(element, correct) {
    element.classList.toggle("is-valid", Boolean(correct));
  }

  /* A wrong answer in a dropdown or number field turns red (the feedback under it explains why). */
  function markResult(element, status) {
    markCorrect(element, status === "ok");
    element.classList.toggle("is-wrong-answer", status === "bad");
  }

  function markStale(feedbackId) {
    if (!state.result) {
      return;
    }
    state.stale = true;
    updateSubmit();
    document.getElementById("logbook-stale").hidden = false;
    document.getElementById("fb-" + feedbackId).classList.add("is-stale");
    Dive.results.render();
  }

  /* Checkbox questions: one line per option, picked or not, and whether that was the right call. */
  function checksFeedback(result, picked, defs, labelFor) {
    var head = result.status === "ok"
      ? "סימנתם בדיוק את מה שצריך."
      : result.status === "partial" ? "חלק מהבחירות מדויקות. הנה פירוט לכל אפשרות:" : "יש כאן בחירה שכדאי לתקן. הנה פירוט לכל אפשרות:";
    var items = Object.keys(defs).map(function (key) {
      var def = defs[key];
      var good = picked[key] === def.right;
      return '<li class="' + (good ? "is-right" : "is-wrong") + '">' + ui.status(good ? "ok" : "bad", picked[key] ? "סימנתם" : "לא סימנתם") +
        " <span>״" + labelFor(key).textContent.trim() + "״ – " + ui.codeify(picked[key] ? def.picked : def.missed) + "</span></li>";
    }).join("");
    return "<span>" + head + '</span><ul class="feedback__list d-grid">' + items + "</ul>";
  }

  function markChecks(selector, attr, picked, defs) {
    document.querySelectorAll(selector).forEach(function (row) {
      var key = row.getAttribute(attr);
      var good = picked[key] === defs[key].right;
      row.classList.toggle("is-right", good && picked[key]);
      row.classList.toggle("is-wrong", !good);
    });
  }

  /* The open question has no right answer: a filled field gets a thank-you, an empty one nothing. */
  /* The open question has no right answer and no minimum length: a filled field gets a thank-you, an empty one nothing. */
  function learnedFeedback(fieldId, feedbackId) {
    var value = document.getElementById(fieldId).value.trim();
    var box = document.getElementById(feedbackId);
    box.classList.remove("is-stale");
    box.innerHTML = value ? '<p class="thanks m-0 fw-bold">' + data.form.thanks + "</p>" : "";
  }

  /* ---------- Steps shared by both tracks' checks ---------- */

  /* Which options of a tick question are ticked: { key: true/false }. */
  function readTicks(idPrefix, defs) {
    var picked = {};
    Object.keys(defs).forEach(function (key) {
      picked[key] = document.getElementById(idPrefix + key).checked;
    });
    return picked;
  }

  /* Returns a function that shows "missing" feedback for one question, or clears it, and records the problem. */
  function missingReporter(results, problems) {
    return function (key, fbId, text, element) {
      if (results[key].status === "missing") {
        setFeedback(fbId, "missing", text);
        problems.push({ element: element, kind: "missing" });
      } else {
        setFeedback(fbId, null);
      }
    };
  }

  /* More ticks than the question allows does not meet the instructions (validation). */
  function checkTickLimit(picked, max, fbId, message, element, problems) {
    var tickedCount = Object.keys(picked).filter(function (key) { return picked[key]; }).length;
    if (tickedCount > max) {
      setFeedback(fbId, "invalid", message);
      problems.push({ element: element, kind: "invalid" });
    }
  }

  /* A changed tick or radio makes its feedback stale and clears the right/wrong marks on its rows. */
  function clearMarksOnChange(inputSelector, rowSelector, staleKey) {
    document.querySelectorAll(inputSelector).forEach(function (input) {
      input.addEventListener("change", function () {
        markStale(staleKey);
        document.querySelectorAll(rowSelector).forEach(function (row) { row.classList.remove("is-right", "is-wrong"); });
      });
    });
  }

  /* Runs the shared part of a check: missing answers first, then the score line. */
  /* problems: [{ element, kind: "missing" | "invalid" }]. Missing answers and answers that do not meet
     the instructions are counted and named separately. */
  function finishCheck(results, problems, answers, showAll) {
    if (problems.length) {
      state.result = null;
      state.stale = false;
      updateSubmit();
      document.getElementById("logbook-stale").hidden = true;
      var missingCount = problems.filter(function (p) { return p.kind === "missing"; }).length;
      var invalidCount = problems.length - missingCount;
      var parts = [];
      if (missingCount) {
        parts.push(missingCount === 1 ? "להשלים שאלה אחת" : "להשלים " + missingCount + " שאלות");
      }
      if (invalidCount) {
        parts.push(invalidCount === 1 ? "לתקן תשובה אחת שלא עומדת בהנחיות" : "לתקן " + invalidCount + " תשובות שלא עומדות בהנחיות");
      }
      var problemText = "יש " + parts.join(" ו") + " לפני הבדיקה.";
      summary.innerHTML = ui.status(invalidCount ? "invalid" : "missing") + " <span>" + problemText + "</span>";
      problems[0].element.focus();
      ui.announce(problemText);
      Dive.results.render();
      return;
    }
    showAll();
    var score = Object.keys(results).reduce(function (sum, key) { return sum + results[key].points; }, 0);
    /* answers: a snapshot of what was checked, so the submit reports exactly these answers. */
    state.result = { track: track(), score: score, total: 4, results: results, answers: answers };
    state.stale = false;
    updateSubmit();
    document.getElementById("logbook-stale").hidden = true;

    /* The score, the summary and every next step now live in the results board under the form. */
    summary.innerHTML = "";
    addFeedbackNav(results);
    Dive.results.render();
    Dive.results.show();
  }

  /* Under the feedback of every question that needs fixing: go on to the next one, or back to the board. */
  function addFeedbackNav(results) {
    var keys = toFix(results);
    keys.forEach(function (key, index) {
      var box = document.getElementById("fb-" + FEEDBACK_IDS[track()][key]);
      var next = keys[index + 1];
      box.insertAdjacentHTML("beforeend", '<p class="feedback__nav d-flex flex-wrap gap-2">' +
        (next ? '<button type="button" class="btn btn-dive btn-sm" data-goto="q:' + next + '">לשאלה הבאה לתיקון</button>' : "") +
        '<button type="button" class="btn btn-back btn-sm" data-goto="results">חזרה ללוח התוצאות<svg class="bi" aria-hidden="true"><use href="#chevron-down"></use></svg></button></p>');
    });
  }

  /* The scored questions of each track, in their on-screen order (Q1 to Q4), and their feedback boxes. */
  var FEEDBACK_IDS = {
    first: { match: "match", first: "first", checks: "checks", count: "count" },
    refresh: { match: "r-match", stage: "r-stage", checks: "r-checks", pick: "r-pick" }
  };

  function toFix(results) {
    return Object.keys(FEEDBACK_IDS[track()]).filter(function (key) {
      return results[key] && results[key].status !== "ok";
    });
  }

  /* ---------- The two tracks' questions (quiz-first.js, quiz-refresh.js) ----------
     Each track builds its own questions; these shared steps are handed to it. */
  function createQuizzes() {
    var kit = {
      setFeedback: setFeedback,
      markField: markField,
      markResult: markResult,
      markStale: markStale,
      readTicks: readTicks,
      missingReporter: missingReporter,
      checkTickLimit: checkTickLimit,
      learnedFeedback: learnedFeedback,
      finishCheck: finishCheck,
      checksFeedback: checksFeedback,
      markChecks: markChecks,
      clearMarksOnChange: clearMarksOnChange,
      isLocked: function () { return submitted; }
    };
    quizzes.first = Dive.quizzes.first(kit);
    quizzes.refresh = Dive.quizzes.refresh(kit);
  }

  /* ---------- Submit ---------- */
  /* Submit is open only after a valid check that has not changed since, and never in review mode. */
  function updateSubmit() {
    if (!submitButton) {
      return;
    }
    submitButton.disabled = submitted || !state.result || state.stale || Dive.lms.isReviewMode();
  }

  function lockForm() {
    form.querySelectorAll("input, select, textarea, button").forEach(function (element) {
      element.disabled = true;
    });
  }

  function showSubmitStatus(kind, text) {
    submitStatus.className = "submit-status is-" + kind;
    submitStatus.textContent = text;
    submitStatus.hidden = false;
    /* The status sits at the top of the dive log, which is already in view: focus it without moving the page. */
    submitStatus.focus({ preventScroll: true });
  }

  var lastOutcome = null;

  /* One sentence on the score and pass/fail, shared by every submit message. */
  function outcomeText(outcome) {
    var text = "הציון שלכם: " + outcome.score + ". ";
    if (outcome.passed) {
      text += "עברתם את היחידה!";
    } else {
      text += "ציון המעבר הוא " + Dive.lms.PASS_MARK + ".";
    }
    if (outcome.keptPass) {
      text += " כבר עברתם את היחידה קודם, ולכן הסטטוס נשאר ״עבר״.";
    }
    if (outcome.keptScore !== null) {
      text += " הציון הקודם (" + outcome.keptScore + ") גבוה יותר, ולכן הוא נשמר.";
    }
    return text;
  }

  /* A score under the pass mark shows in red; green only when the unit counts as passed. */
  function outcomeKind(outcome) {
    return outcome.passed || outcome.keptPass ? "ok" : "failed";
  }

  function onSaveResult(ok) {
    retryButton.hidden = ok;
    if (ok) {
      showSubmitStatus(outcomeKind(lastOutcome), "נשמר במערכת הלמידה בשעה " + Dive.lms.clockTime(new Date(), true) + ". " + outcomeText(lastOutcome));
    } else {
      showSubmitStatus("error", "השמירה במערכת הלמידה נכשלה. אל תסגרו את החלון ונסו שוב.");
    }
  }

  /* "הגשה" opens a short confirmation first: the score, pass or not, and that answers lock after submitting. */
  function confirmSubmit() {
    if (submitted || submitButton.disabled) {
      return;
    }
    /* A plain confirmation, no push to keep fixing: the learner chose to submit.
       It stays because submitting test answers cannot be undone (WCAG 3.3.4). */
    var body = "<p>הציון שלכם: <strong>" + percent() + " מתוך 100</strong>.</p>" +
      "<p>אחרי ההגשה אי אפשר לשנות תשובות או להחליף מסלול.</p>";
    if (!Dive.lms.isConnected()) {
      body += "<p>היחידה פתוחה מחוץ למערכת הלמידה, ולכן הציון לא יישמר.</p>";
    }
    document.getElementById("submit-confirm-body").innerHTML = body;
    confirmModal.show();
  }

  function submit() {
    /* Disable first, so a fast double click reports only once. */
    if (submitted || submitButton.disabled) {
      return;
    }
    submitted = true;
    updateSubmit();
    lockForm();
    /* After submitting, the track can no longer change. */
    Dive.track.lock();

    var score = percent();
    var learned = document.getElementById(quiz().learnedId).value;
    if (!Dive.lms.isConnected()) {
      lastOutcome = Dive.lms.outcomeFor(score);
      Dive.lms.clearLocation();
      Dive.results.finish(lastOutcome, learned);
      showSubmitStatus(lastOutcome.passed ? "local" : "failed", "ההגשה הסתיימה. " + outcomeText(lastOutcome) + " הציון לא נשמר, כי היחידה פתוחה מחוץ למערכת הלמידה.");
      return;
    }
    Dive.results.finish(Dive.lms.outcomeFor(score), learned);
    /* A short "saving" state first, so the learner sees that something is happening. */
    showSubmitStatus("saving", "שומרים את ההגשה במערכת הלמידה…");
    window.setTimeout(function () {
      lastOutcome = Dive.lms.submitAttempt(Dive.report.buildInteractions(state.result, learned), score);
      onSaveResult(lastOutcome.ok);
    }, 60);
  }

  function bindCounter(fieldId, countId, feedbackId) {
    var field = document.getElementById(fieldId);
    var NEAR = 230;
    var warned = false;
    function update() {
      var counter = document.getElementById(countId);
      counter.textContent = field.value.length + "/" + field.maxLength + " תווים";
      counter.classList.toggle("is-near", field.value.length >= NEAR);
    }
    field.addEventListener("input", function () {
      update();
      /* Announced once when the limit gets close, not on every key. */
      if (field.value.length >= NEAR && !warned) {
        warned = true;
        ui.announce("נותרו " + (field.maxLength - field.value.length) + " תווים.");
      } else if (field.value.length < NEAR) {
        warned = false;
      }
      if (state.result) {
        document.getElementById(feedbackId).classList.add("is-stale");
      }
    });
    return update;
  }

  var counters = [];

  /* Clears every answer in both tracks (used when the learner switches track). */
  function reset() {
    form.reset();
    quizzes.first.reset();
    quizzes.refresh.reset();
    form.querySelectorAll(".feedback").forEach(function (box) {
      box.innerHTML = "";
      box.classList.remove("is-stale");
    });
    counters.forEach(function (update) { update(); });
    state.result = null;
    state.stale = false;
    summary.innerHTML = "";
    document.getElementById("logbook-stale").hidden = true;
    updateSubmit();
    Dive.results.render();
  }

  function init() {
    form = document.getElementById("logbook-form");
    summary = document.getElementById("logbook-summary");
    submitButton = document.getElementById("logbook-submit");
    submitStatus = document.getElementById("logbook-submit-status");
    retryButton = document.getElementById("logbook-retry");

    createQuizzes();

    confirmModal = window.bootstrap.Modal.getOrCreateInstance(document.getElementById("submit-confirm"));
    submitButton.addEventListener("click", confirmSubmit);
    document.getElementById("submit-confirm-go").addEventListener("click", function () {
      confirmModal.hide();
      submit();
    });
    retryButton.addEventListener("click", function () {
      onSaveResult(Dive.lms.retry());
    });
    counters.push(bindCounter("q-learned", "q-learned-count", "fb-learned"));
    counters.push(bindCounter("r-learned", "r-learned-count", "fb-r-learned"));
    updateSubmit();

    /* Start empty: browsers may restore old answers after a reload. */
    form.reset();
    quizzes.first.match.render();
    quizzes.refresh.match.render();
    quizzes.first.listen();
    quizzes.refresh.listen();
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!submitted) {
        quiz().check();
      }
    });
  }

  /* True once anything in the form was answered or checked (used to decide whether a track switch needs a warning). */
  function hasProgress() {
    if (state.result) {
      return true;
    }
    if (Object.keys(quizzes.first.match.pairs()).length || Object.keys(quizzes.refresh.match.pairs()).length) {
      return true;
    }
    return Array.prototype.some.call(form.querySelectorAll("input, select, textarea"), function (field) {
      return field.type === "checkbox" || field.type === "radio" ? field.checked : field.value.trim() !== "";
    });
  }

  return {
    init: init,
    reset: reset,
    hasProgress: hasProgress,
    isSubmitted: function () { return submitted; },
    check: function () {
      if (!submitted) {
        quiz().check();
      }
    },
    toFix: toFix,
    feedbackId: function (key) { return "fb-" + FEEDBACK_IDS[track()][key]; },
    questionKeys: function () { return Object.keys(FEEDBACK_IDS[track()]); },
    learnedText: function () { return document.getElementById(quiz().learnedId).value.trim(); },
    links: function (result, wreckScore) { return quizzes[result.track].links(result, wreckScore); }
  };
})();
