/* Results board (after a check), the action bar that leads back to it, and the dive log (after submitting).
   The board gathers everything in one place: score against the pass mark, the summary of the scored
   activities, a row per question, how the plugin's parts work together, and the next step (fix or submit),
   so the learner never has to scroll up and down to find the submit button. */
window.Dive = window.Dive || {};

Dive.results = (function () {
  var ui = Dive.ui;
  var data = Dive.content;
  var formState = Dive.state.form;
  var wreckState = Dive.state.wreck;

  var board, bar, divelog;
  var formInView = false;
  var boardInView = false;
  var typing = false;
  var chainTimer = null;
  var chainLit = 0;

  var track = Dive.progress.track;
  var percent = Dive.progress.formPercent;

  /* Scrolls an element into view and moves the keyboard focus to its title.
     jump: scroll at once (used when the page under the learner has just changed). */
  function goTo(element, focusTarget, jump) {
    element.scrollIntoView({ behavior: jump ? "instant" : Dive.motion.scrollBehavior(), block: "start" });
    var target = focusTarget || element;
    if (!target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
    }
    target.focus({ preventScroll: true });
  }

  /* ---------- Question titles, read from the form itself so the text exists once ---------- */
  function questionOf(key) {
    return document.getElementById(Dive.logbook.feedbackId(key)).closest(".question");
  }

  function questionTitle(key) {
    var title = questionOf(key).querySelector("legend, .question__title").cloneNode(true);
    title.querySelectorAll(".optional").forEach(function (part) { part.remove(); });
    return title.innerHTML.trim();
  }

  function goToQuestion(key) {
    var question = questionOf(key);
    goTo(question, question.querySelector("legend, .question__title"));
  }

  /* ---------- Score line and gauge ---------- */
  function scoreHtml() {
    var score = percent();
    var pass = Dive.lms.PASS_MARK;
    var allRight = Dive.logbook.toFix(formState.result.results).length === 0;
    var passed = score >= pass;
    var level = passed ? "ok" : score === 0 ? "bad" : "partial";
    var word = allRight ? "מושלם" : passed ? "עובר" : "עוד לא עובר";
    var line = allRight
      ? "עניתם נכון על כל השאלות."
      : passed
        ? "עברתם את ציון המעבר. אפשר לתקן את מה שנשאר, או להגיש."
        : "חסרות " + (pass - score) + " נקודות לציון המעבר. תקנו לפי המשוב ובדקו שוב.";
    return '<div class="results__head d-flex flex-wrap align-items-baseline">' + ui.status(level, word) +
      '<span class="results__num">' + score + "<small> מתוך 100</small></span>" +
      '<span class="results__line fw-semibold">' + line + "</span></div>" +
      '<div class="gauge position-relative mt-3" role="img" aria-label="' + score + " מתוך 100. ציון המעבר " + pass + '.">' +
      '<span class="gauge__fill position-absolute gauge__fill--' + level + '" style="--value: ' + score + '%"></span>' +
      '<span class="gauge__pass position-absolute" style="--pass: ' + pass + '%"></span></div>' +
      '<p class="gauge__legend fw-bold" style="--pass: ' + pass + '%" aria-hidden="true">' + pass + " = מעבר</p>";
  }

  /* ---------- How many parts each question has (for "X of 5 right") ---------- */
  function counts() {
    return track() === "refresh"
      ? { match: data.refreshForm.match.items.length, checks: Object.keys(data.refreshForm.checks).length }
      : { match: data.form.matchRoles.length, checks: Object.keys(data.form.checks).length };
  }

  /* ---------- One row per scored question ---------- */
  function row(status, title, detail, action) {
    return '<li class="results__row d-grid align-items-center">' + status + '<span class="results__what d-grid"><span class="results__title fw-semibold">' + title + "</span>" +
      (detail ? '<span class="results__detail">' + detail + "</span>" : "") + "</span>" +
      (action || "") + "</li>";
  }

  function questionDetail(key, result) {
    var n = counts();
    if (key === "match") {
      return result.right + " מתוך " + n.match + " התאמות נכונות";
    }
    if (key === "checks") {
      return result.right + " מתוך " + n.checks + " החלטות נכונות";
    }
    return result.status === "ok" ? "התשובה נכונה" : "התשובה לא נכונה";
  }

  function questionsHtml() {
    var results = formState.result.results;
    return Dive.logbook.questionKeys().map(function (key, index) {
      var result = results[key];
      var word = result.status === "ok" ? "נכון" : result.status === "partial" ? "חלקי" : "לא נכון";
      var action = result.status === "ok" ? "" :
        '<button type="button" class="btn btn-outline-dark btn-sm" data-goto="q:' + key + '">לשאלה<span class="visually-hidden"> ' + (index + 1) + "</span></button>";
      return row(ui.status(result.status, word), questionTitle(key),
        questionDetail(key, result), action);
    }).join("");
  }

  /* ---------- Summary: the activities, a message, and where to go back to ---------- */
  function summaryHtml() {
    var refresh = track() === "refresh";
    var wreckValid = wreckState.result && !wreckState.stale;
    var result = formState.result;
    var allRight = Dive.logbook.toFix(result.results).length === 0;
    var perfect = wreckValid && wreckState.result.score === 6 && allRight;
    var wreckLine = (refresh ? "תיקון הסידור של עמית" : "שיבוץ הקבצים") + ": <strong>" +
      (wreckValid ? wreckState.result.score + " מתוך 6 במקום" : "עדיין לא נבדק") + "</strong>";
    var wreckGo = wreckValid && wreckState.result.score === 6 ? "" :
      ' <button type="button" class="btn btn-outline-dark btn-sm" data-goto="#wreck">לתרגול</button>';
    var lines = '<ul class="summary__list list-unstyled m-0 d-grid gap-2"><li>' + wreckLine + wreckGo + "</li>" +
      "<li>בדיקת ההבנה: <strong>" + percent() + " מתוך 100</strong></li></ul>";

    /* No message until the sorting practice is checked: the line above already says it was not. */
    var tone = "";
    var message = "";
    if (wreckValid && perfect) {
      tone = "is-ok";
      message = ui.status("ok", "עמדתם בכל היעדים") + " <span>כל הפעילויות הושלמו בלי טעויות. אפשר להגיש בלב שלם.</span>";
    } else if (wreckValid) {
      tone = "is-partial";
      message = ui.status("partial", "השלמתם, אבל עם טעויות") + " <span>עברתם על כל הפעילויות, ונשארו כמה תשובות לא מדויקות. כדאי לחזור לחלקים שבקישורים, לתקן ולבדוק שוב לפני ההגשה.</span>";
    }
    var list = Dive.logbook.links(result, wreckValid ? wreckState.result.score : 6);
    var links = list.length && !perfect ? '<p class="summary__links fw-bold">כדאי לחזור אל: ' + list.join(" · ") + "</p>" : "";
    return lines + (message ? '<p class="summary__message ' + tone + '">' + message + "</p>" : "") + links;
  }

  /* ---------- Next step: fix, check again, or submit ---------- */
  function renderActions() {
    var open = Dive.logbook.toFix(formState.result.results);
    var stale = formState.stale;
    var fix = document.getElementById("results-fix");
    var recheck = document.getElementById("results-recheck");
    var submit = document.getElementById("logbook-submit");

    document.getElementById("results-stale").hidden = !stale;
    recheck.hidden = !stale;
    fix.hidden = stale || open.length === 0;
    fix.textContent = open.length === 1 ? "לתקן שאלה אחת" : "לתקן " + open.length + " שאלות";
    fix.dataset.goto = open.length ? "q:" + open[0] : "";
    /* One primary button at a time: submit is primary only when there is nothing left to fix. */
    var primary = !stale && open.length === 0;
    submit.textContent = "הגשה";
    submit.classList.toggle("btn-dive", primary);
    submit.classList.toggle("btn-outline-dark", !primary);
  }

  /* ---------- Action bar ---------- */
  function renderBar() {
    var show = hasResult() && !Dive.logbook.isSubmitted() && formInView && !boardInView && !typing;
    bar.hidden = !show;
    document.documentElement.classList.toggle("has-results-bar", show);
    if (!show) {
      return;
    }
    var open = Dive.logbook.toFix(formState.result.results).length;
    var score = percent();
    document.getElementById("results-bar-status").innerHTML =
      ui.status(score >= Dive.lms.PASS_MARK ? "ok" : "partial", String(score)) + '<span class="visually-hidden"> מתוך 100</span>';
    document.getElementById("results-bar-text").textContent = formState.stale
      ? "שיניתם תשובה"
      : open ? (open === 1 ? "שאלה אחת לתיקון" : open + " שאלות לתיקון") : "הכול נכון, אפשר להגיש";
    document.getElementById("results-bar-recheck").hidden = !formState.stale;
  }

  /* ---------- Board ---------- */
  /* A result counts only for the track it was checked in (the form is cleared on a track switch). */
  function hasResult() {
    return Boolean(formState.result) && formState.result.track === track();
  }

  function render() {
    if (!board) {
      return;
    }
    var visible = hasResult() && !Dive.logbook.isSubmitted();
    board.hidden = !visible;
    if (visible) {
      document.getElementById("results-score").innerHTML = scoreHtml();
      document.getElementById("results-questions").innerHTML = questionsHtml();
      document.getElementById("results-summary").innerHTML = summaryHtml();
      renderActions();
    }
    renderBar();
  }

  /* After a check: move to the board and put the focus on its title. */
  function show() {
    goTo(board, document.getElementById("results-title"));
  }

  /* ---------- Dive log after submitting ---------- */
  function minutesText(minutes) {
    return minutes === 1 ? "דקה אחת" : minutes + " דקות";
  }

  function metaHtml() {
    var wreckValid = wreckState.result && !wreckState.stale;
    var items = [
      ["מסלול", data.tracks.labels[track()]],
      ["תאריך", new Date().toLocaleDateString("he-IL")],
      ["משך הצלילה", minutesText(Dive.lms.minutesSinceStart())],
      ["עומק מרבי", Math.round(Dive.engine.state.maxDepth) + " מ׳"],
      [track() === "refresh" ? "תיקון הסידור" : "סידור הקבצים", wreckValid ? wreckState.result.score + " מתוך 6 במקום" : "לא נבדק"]
    ];
    return items.map(function (item) {
      return '<div class="divelog__item"><dt>' + item[0] + "</dt><dd>" + item[1] + "</dd></div>";
    }).join("");
  }

  function resultHtml(outcome) {
    var passed = outcome.passed || outcome.keptPass;
    var html = '<div class="results__head d-flex flex-wrap align-items-baseline">' + ui.status(passed ? "ok" : "bad", passed ? "עבר" : "לא עבר") +
      '<span class="results__num">' + outcome.score + "<small> מתוך 100</small></span></div>";
    if (!passed) {
      var links = Dive.logbook.links(formState.result, wreckState.result && !wreckState.stale ? wreckState.result.score : 6);
      html += '<div class="divelog__again"><p><strong>צלילה חוזרת.</strong> לא כל צלילה עולה בפעם הראשונה. ' +
        (Dive.lms.isConnected() ? "כדי לשפר את הציון, פתחו ניסיון חדש ביחידה במערכת הלמידה." : "כדי לנסות שוב, רעננו את הדף.") + "</p>" +
        (links.length ? "<p>כדאי לחזור קודם אל: " + links.join(" · ") + "</p>" : "") + "</div>";
    }
    return html;
  }

  /* The chain lights up link by link, like a request moving through the plugin. Without motion it is lit at once. */
  function chainLinks() {
    return document.querySelectorAll("#divelog-chain li");
  }

  function lightChain(count) {
    var links = chainLinks();
    chainLit = Math.min(count, links.length);
    links.forEach(function (link, index) {
      link.classList.toggle("is-lit", index < chainLit);
    });
    var step = document.getElementById("divelog-chain-step");
    step.textContent = chainLit >= links.length ? "שולחים בקשה חדשה מההתחלה" : "הבקשה מתקדמת חוליה אחת";
  }

  function autoLight() {
    window.clearInterval(chainTimer);
    lightChain(0);
    chainTimer = window.setInterval(function () {
      lightChain(chainLit + 1);
      if (chainLit >= chainLinks().length) {
        window.clearInterval(chainTimer);
      }
    }, 650);
  }

  function stepChain() {
    window.clearInterval(chainTimer);
    var total = chainLinks().length;
    lightChain(chainLit >= total ? 1 : chainLit + 1);
    document.getElementById("divelog-chain-status").textContent = "חוליה " + chainLit + " מתוך " + total + ": " +
      chainLinks()[chainLit - 1].textContent.trim();
  }

  /* Rising bubbles over the page when the dive ends (every submit): decorative, short, no flashing. */
  function surface() {
    if (!Dive.motion.isEnabled()) {
      return;
    }
    var layer = document.getElementById("surfacing");
    var html = '<span class="surfacing__light position-absolute"></span>';
    for (var index = 0; index < 18; index += 1) {
      html += '<span class="surfacing__bubble position-absolute rounded-circle" style="--x: ' + Math.round(Math.random() * 100) + "%; --size: " +
        (8 + Math.round(Math.random() * 22)) + "px; --delay: " + Math.round(Math.random() * 900) + 'ms"></span>';
    }
    layer.innerHTML = html;
    layer.hidden = false;
    window.setTimeout(function () {
      layer.hidden = true;
      layer.innerHTML = "";
    }, 2800);
  }

  function finish(outcome, learned) {
    var name = Dive.lms.learnerName();
    board.hidden = true;
    renderBar();
    document.getElementById("debrief-title").textContent = name ? "יומן הצלילה של " + name : "יומן הצלילה שלכם";
    document.getElementById("divelog-meta").innerHTML = metaHtml();
    document.getElementById("debrief-result").innerHTML = resultHtml(outcome);
    var quote = document.getElementById("divelog-quote");
    quote.hidden = !learned.trim();
    quote.innerHTML = '<p class="divelog__quote-title m-0 fw-bold">מה אני לוקח/ת איתי</p><p class="divelog__quote-text"></p>';
    quote.querySelector(".divelog__quote-text").textContent = learned.trim();
    /* The chain moves from the board into the log, whole and ready to light up. */
    var chain = document.getElementById("chain-block");
    divelog.insertBefore(chain, divelog.querySelector(".divelog__actions"));
    chain.querySelector(".chain__controls").hidden = false;
    divelog.hidden = false;
    divelog.classList.toggle("is-passed", outcome.passed || outcome.keptPass);
    /* The board above was just removed, so the page under the learner moved: jump straight to the log's top,
       never a slow scroll that starts at the bottom of the log. */
    goTo(divelog, document.getElementById("debrief-title"), true);
    surface();
    if (Dive.motion.isEnabled()) {
      autoLight();
    } else {
      lightChain(chainLinks().length);
    }
  }

  /* ---------- Links and buttons that move around the board, the questions and the sections ---------- */
  function onGoto(event) {
    var button = event.target.closest("[data-goto]");
    if (!button || !button.dataset.goto) {
      return;
    }
    var target = button.dataset.goto;
    if (target === "results") {
      show();
    } else if (target.indexOf("q:") === 0) {
      goToQuestion(target.slice(2));
    } else if (target.charAt(0) === "#") {
      var section = document.querySelector(target);
      goTo(section, section.querySelector("h2"));
    }
  }

  function init() {
    board = document.getElementById("results");
    bar = document.getElementById("results-bar");
    divelog = document.getElementById("debrief");

    document.getElementById("logbook").addEventListener("click", onGoto);
    document.getElementById("results-recheck").addEventListener("click", Dive.logbook.check);
    document.getElementById("results-bar-recheck").addEventListener("click", Dive.logbook.check);
    document.getElementById("results-bar-go").addEventListener("click", show);
    document.getElementById("divelog-chain-step").addEventListener("click", stepChain);
    document.getElementById("divelog-print").addEventListener("click", function () { window.print(); });

    /* The bar shows only while the learner is in the form and the board is out of view. */
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        boardInView = entries[0].isIntersecting;
        renderBar();
      }).observe(board);
      var observer = new IntersectionObserver(function (entries) {
        formInView = entries[0].isIntersecting;
        renderBar();
      }, { rootMargin: "0px 0px -20% 0px" });
      observer.observe(document.getElementById("logbook-form"));
    }

    /* On small screens the bar steps aside while typing, so it never covers the field or the keyboard. */
    var form = document.getElementById("logbook-form");
    form.addEventListener("focusin", function (event) {
      typing = window.innerWidth < 768 && /^(INPUT|TEXTAREA)$/.test(event.target.tagName) && event.target.type !== "checkbox" && event.target.type !== "radio";
      renderBar();
    });
    form.addEventListener("focusout", function () {
      typing = false;
      renderBar();
    });
  }

  return { init: init, render: render, show: show, finish: finish };
})();
