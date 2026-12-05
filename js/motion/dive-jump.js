/* The jump into the water when a track is chosen. Each track card has its own diver, in the card's colour.
   On a choice, that diver leaps off the card in one smooth arc, dives into the water, and glides on, shrinking,
   to the side depth gauge, landing exactly on the small diver of the rail (same size, same colour, same spot),
   so the two read as one diver. The card's diver stays "in the water" (hidden) while its track is the chosen one.
   The whole path is one continuous motion driven frame by frame: no stops between the jump and the swim.
   Decorative only (aria-hidden), and skipped when motion is off or the reader prefers reduced motion. */
window.Dive = window.Dive || {};

Dive.diveJump = (function () {
  var DURATION = 2000;
  /* Share of the time spent in the air; the rest is the glide to the rail. */
  var AIR = 0.38;
  var HEIGHT = 110;
  var root = document.documentElement;

  function canPlay() {
    return Boolean(Dive.motion && Dive.motion.isEnabled()) && typeof window.requestAnimationFrame === "function";
  }

  function center(box) {
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, w: box.width, h: box.height };
  }

  /* The rail diver right now (it moves while the page scrolls), or null when the gauge is hidden (narrow screens). */
  function railTarget() {
    var rail = document.querySelector(".depth-hud__figure");
    if (!rail || !rail.getClientRects().length) {
      return null;
    }
    var box = rail.getBoundingClientRect();
    return box.width ? center(box) : null;
  }

  function lerp(start, end, amount) {
    return start + (end - start) * amount;
  }

  function easeInOut(time) {
    return time < 0.5 ? 2 * time * time : 1 - Math.pow(-2 * time + 2, 2) / 2;
  }

  /* Starts fast (it keeps the speed of the dive) and slows down into the rail. */
  function easeOut(time) {
    return 1 - Math.pow(1 - time, 3);
  }

  /* Step 1, before the track opens: copy the card's diver exactly (size, place, head up), while the layout is
     still the one the reader sees. Returns { start(afterSplash) }. */
  function prepare(card) {
    var source = card && card.querySelector(".track-card__diver");
    if (!source || !canPlay()) {
      return { start: function (afterSplash) { afterSplash(); } };
    }
    var from = center(source.getBoundingClientRect());
    var water = { x: from.x - 20, y: Math.min(window.innerHeight - 50, card.getBoundingClientRect().bottom + 110) };

    var layer = document.createElement("div");
    layer.className = "dive-jump dive-jump--" + card.dataset.track;
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = '<svg class="dive-jump__diver position-absolute d-block"><use href="#diver"></use></svg><span class="dive-jump__splash position-absolute rounded-circle"></span>';
    document.body.appendChild(layer);
    var diver = layer.firstChild;
    var splash = layer.lastChild;
    diver.style.width = from.w + "px";
    diver.style.height = from.h + "px";
    root.classList.add("is-diver-flying");
    place(diver, from, from.x, from.y, 180, 1);

    return {
      /* Step 2, after the track has opened: wait two frames so the heavy layout of the new content is done,
         then run the whole flight. afterSplash starts the scroll into the track. */
      start: function (afterSplash) {
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            fly(diver, splash, layer, from, water, afterSplash);
          });
        });
      }
    };
  }

  function place(diver, size, x, y, turn, scale) {
    diver.style.transform = "translate3d(" + (x - size.w / 2) + "px, " + (y - size.h / 2) + "px, 0) rotate(" + turn + "deg) scale(" + scale + ")";
  }

  function fly(diver, splash, layer, from, water, afterSplash) {
    var began = null;
    var splashed = false;
    /* The glide's bend: it carries on downward from the dive before turning to the rail. */
    var bend = { x: water.x, y: water.y + 130 };

    function frame(now) {
      began = began === null ? now : began;
      var progress = Math.min(1, (now - began) / DURATION);

      if (progress < AIR) {
        /* In the air: steady sideways, a gravity arc up and down, turning from head-up to head-down. */
        var airProgress = progress / AIR;
        var x = lerp(from.x, water.x, airProgress);
        var y = lerp(from.y, water.y, airProgress) - 4 * HEIGHT * airProgress * (1 - airProgress);
        place(diver, from, x, y, lerp(180, 360, easeInOut(airProgress)), 1);
      } else {
        if (!splashed) {
          splashed = true;
          splash.style.left = water.x + "px";
          splash.style.top = water.y + "px";
          splash.classList.add("is-on");
          afterSplash();
        }
        /* Under water: one curve from the splash to the rail diver, which may move while the page scrolls. */
        var glide = easeOut((progress - AIR) / (1 - AIR));
        var target = railTarget() || { x: water.x, y: window.innerHeight + from.h, w: from.w * 0.4 };
        /* Quadratic Bezier weights for the splash point, the bend and the rail diver. */
        var fromSplash = (1 - glide) * (1 - glide);
        var fromBend = 2 * (1 - glide) * glide;
        var fromRail = glide * glide;
        place(diver, from,
          fromSplash * water.x + fromBend * bend.x + fromRail * target.x,
          fromSplash * water.y + fromBend * bend.y + fromRail * target.y,
          360, lerp(1, target.w / from.w, glide));
      }

      if (progress < 1) {
        window.requestAnimationFrame(frame);
      } else {
        /* Hand-over: the rail diver appears in the very same spot, and the flying one is gone. */
        root.classList.remove("is-diver-flying");
        layer.remove();
      }
    }
    window.requestAnimationFrame(frame);
  }

  return { prepare: prepare };
})();
