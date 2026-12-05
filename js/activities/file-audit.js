/* Refresh track of the main practice: the two steps of checking a colleague's arrangement.
   Step 1 (spot): flag the files that are out of place, then see a mark and an explanation for each file.
   Step 2 (fix): move them (with the moves of file-sorting.js), then the same route check as the first track.
   file-sorting.js creates this with the tools it shares (kit) and calls it while rendering and on clicks. */
window.Dive = window.Dive || {};

Dive.wreckAudit = function (kit) {
  var data = Dive.content;
  var state = Dive.state.wreck;
  var ui = Dive.ui;
  var arrangement = Dive.content.tracks.arrangement;
  var tree = kit.tree;
  var summary = kit.summary;
  var details = kit.details;
  var isRefresh = kit.isRefresh;
  var isSpotting = kit.isSpotting;
  var render = kit.render;
  var markChip = kit.markChip;
  var clearReplay = kit.clearReplay;
  var clearSelection = kit.clearSelection;

  /* Labels, steps and which helpers are offered depend on the track and the phase. */
  function renderPhase() {
    var refresh = isRefresh();
    var spotting = isSpotting();
    document.getElementById("wreck-tray-box").hidden = refresh;
    document.getElementById("wreck-area").classList.toggle("wreck--full", refresh);
    var stage = state.phase === "fix" ? "fix" : "spot";
    document.getElementById("wreck-check-label").textContent = spotting ? "בדיקת הזיהוי" : "בדיקת הסידור";
    document.getElementById("wreck-check").hidden = refresh && state.phase === "spotted";
    document.getElementById("audit-next-box").hidden = !(refresh && state.phase === "spotted");
    document.getElementById("audit-next-quiet").hidden = !(refresh && state.phase === "spotted");
    document.getElementById("wreck-reset-refresh").textContent = state.phase === "fix"
      ? "הקבצים יחזרו למקום שבו עמית השאיר אותם, ותוכלו לתקן שוב. הזיהוי משלב 1 יישאר."
      : "הסימונים יימחקו, ותוכלו לזהות מחדש.";
    document.getElementById("audit-task-spot").hidden = !spotting;
    document.getElementById("audit-task-fix").hidden = !refresh || spotting;
    document.getElementById("audit-stage-title").textContent = stage === "fix"
      ? "שלב 2 מתוך 2: מחזירים את הקבצים הביתה"
      : "שלב 1 מתוך 2: מאתרים קבצים שלא במקום";
    var spotItem = document.querySelector('[data-audit-step="spot"]');
    var spotInner = '<span class="audit-steps__n d-grid rounded-circle fw-bold" aria-hidden="true">1</span><span>מאתרים</span>';
    spotItem.innerHTML = refresh && stage === "fix"
      ? '<button type="button" class="audit-steps__back d-inline-flex align-items-center gap-2" id="audit-back" aria-label="מאתרים: חזרה לשלב 1">' + spotInner + "</button>"
      : spotInner;
    document.querySelectorAll("[data-audit-step]").forEach(function (item) {
      var step = item.dataset.auditStep;
      item.classList.toggle("is-current", refresh && step === stage);
      item.classList.toggle("is-done", refresh && step === "spot" && stage === "fix");
      if (refresh && step === stage) {
        item.setAttribute("aria-current", "step");
      } else {
        item.removeAttribute("aria-current");
      }
    });
  }

  /* Refresh step 1: one entry per file, then the fix step opens with the misplaced files tagged. */
  function check() {
    var result = Dive.scoring.scoreAudit(state.flags, arrangement);
    var flaggedCount = Object.keys(state.flags).filter(function (id) { return state.flags[id]; }).length;
    if (!flaggedCount) {
      summary.innerHTML = ui.status("missing") + " <span>עוד לא סימנתם אף קובץ. לחצו על קובץ שנראה לכם לא במקום.</span>";
      ui.announce("עוד לא סימנתם אף קובץ.");
      summary.focus();
      return;
    }
    state.audit = {
      right: result.right,
      total: result.total,
      wrongIds: result.results.filter(function (item) { return item.wrong; }).map(function (item) { return item.id; })
    };
    state.phase = "spotted";
    render();
    showAudit(result);
    summary.focus();
  }

  /* The results of step 1: a mark on each file and one entry per file. Also shown again when the learner
     comes back to step 1 from step 2. */
  function showAudit(result) {
    var notes = Dive.content.tracks.auditNotes;
    /* The mark on each file says whether the learner's call about it was right (green ✓) or not (red ✗),
       not whether the file itself is in place. */
    result.results.forEach(function (item) {
      markChip(item.id, item.correct);
    });
    details.innerHTML = result.results.map(function (item) {
      var file = ui.byId(data.files, item.id);
      var word, kind, body;
      if (item.wrong && item.flagged) {
        kind = "ok"; word = "זיהיתם נכון"; body = "הקובץ באמת לא במקום. " + notes[item.id];
      } else if (item.wrong) {
        kind = "bad"; word = "פספסתם"; body = "הקובץ הזה לא במקום, ולא סימנתם אותו. " + notes[item.id];
      } else if (item.flagged) {
        kind = "bad"; word = "סימון לא נכון"; body = "הקובץ הזה דווקא במקום. " + file.explain;
      } else {
        kind = "ok"; word = "נכון, הוא במקום"; body = "לא סימנתם אותו, ובצדק: הוא בדיוק איפה שהוא צריך להיות.";
      }
      return '<li class="' + (kind === "ok" ? "is-right" : "is-wrong") + '">' +
        '<p class="wreck__file">' + ui.status(kind, word) + " " + ui.fileName(file.name) + "</p><p>" + ui.codeify(body) + "</p></li>";
    }).join("");

    var messages = {
      ok: "עין של בודקים! זיהיתם נכון את כל ששת הקבצים.",
      partial: "חלק מהזיהויים מדויקים, וחלק עוד מתחבאים. הפירוט למטה מסביר כל קובץ.",
      bad: "הפעם הזיהוי לא הצליח, וזה בסדר. הפירוט למטה מסביר כל קובץ."
    };
    summary.innerHTML = ui.status(result.level, "זיהוי: " + result.right + " מתוך 6") + " <span>" + messages[result.level] +
      " כשתסיימו לקרוא, המשיכו לשלב 2 ותקנו את הסידור.</span>";
    ui.announce(messages[result.level] + " כשתסיימו לקרוא, המשיכו לשלב 2.");
  }

  function goToStageTitle() {
    var title = document.getElementById("audit-stage-title");
    title.scrollIntoView({ block: "start", behavior: Dive.motion.scrollBehavior() });
    title.focus({ preventScroll: true });
  }

  /* Step 2 starts only when the learner asks for it, with the misplaced files tagged.
     Coming back from step 1, the files are where the learner left them. */
  function startFix() {
    clearReplay();
    state.phase = "fix";
    if (state.fixPlacements) {
      state.placements = state.fixPlacements;
      state.fixPlacements = null;
    }
    summary.textContent = "";
    details.innerHTML = "";
    render();
    goToStageTitle();
    ui.announce("שלב 2 מתוך 2: מחזירים את הקבצים הביתה.");
  }

  /* Back to step 1 from step 2: the identification and its feedback, as they were checked.
     The moves made in step 2 are kept for when the learner returns. */
  function backToSpot() {
    clearReplay();
    state.fixPlacements = Object.assign({}, state.placements);
    state.placements = Object.assign({}, arrangement);
    state.phase = "spotted";
    clearSelection();
    render();
    showAudit(Dive.scoring.scoreAudit(state.flags, arrangement));
    goToStageTitle();
  }

  /* Step 1: a click on a file flags it (or clears the flag) until the identification is checked. */
  function toggleFlag(id) {
    if (state.phase === "spotted") {
      return;
    }
    state.flags[id] = !state.flags[id];
    render();
    tree.querySelector('.file-chip[data-file="' + id + '"]').focus();
    ui.announce(ui.byId(data.files, id).name + (state.flags[id] ? " סומן לתיקון." : " כבר לא מסומן."));
  }

  return { renderPhase: renderPhase, check: check, startFix: startFix, backToSpot: backToSpot, toggleFlag: toggleFlag };
};
