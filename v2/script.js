/* Mid-Month Check-In prototype: behaviour
   All numbers are sample data. Nothing is saved or sent; calculations run in the browser. */
(function() {
  "use strict";

  /* ---------- Sample configuration (mock data, not a real tariff) ---------- */
  var CONFIG = {
    cycleDays: 30,
    slabTop: 400, // units where the top slab starts
    gaugeMax: 500, // right-hand end of the slab gauge
    acKw: 1.5,
    acDuty: 0.6, // air conditioner: power and compressor duty factor
    geyserKw: 2.0, // geyser power
    fridgeKw: 0.15,
    fridgeDuty: 0.4, // fridge: power and duty factor
    rangeNormal: 0.20, // +/- range shown around each estimate
    rangeUnsure: 0.35, // wider range when the user does not know the hours
    defaultAcHours: "8",
    defaultGeyserMin: "30"
  };

  var ICONS = {
    AC: "i-ac",
    Geyser: "i-geyser",
    Fridge: "i-fridge",
    Other: "i-other"
  };

  /* ---------- State ---------- */
  var state = {
    role: "family",
    ac: null,
    gy: null,
    other: null,
    notSure: false,
    re: "22",
    result: null
  };

  /* ---------- Small helpers ---------- */
  function $(id) {
    return document.getElementById(id);
  }

  function show(id, on) {
    $(id).classList.toggle("hide", !on);
  }

  function num(id) {
    var v = $(id).value.trim();
    return v === "" ? NaN : parseInt(v, 10);
  }

  function pad(n) {
    return String(n).padStart(5, "0");
  }

  function f1(x) {
    return (Math.round(x * 10) / 10).toFixed(1);
  }

  function clamp(x, lo, hi) {
    return Math.max(lo, Math.min(hi, x));
  }

  function message(id, title, body) {
    var el = $(id);
    el.innerHTML = "<b class=\"t\">" + title + "</b>" + (body || "");
    el.classList.remove("hide");
  }

  function setChips(group, value) {
    var chips = group.querySelectorAll(".chip");
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute("aria-pressed", chips[i].getAttribute("data-v") === String(value) ? "true" : "false");
    }
  }

  /* ---------- Navigation and stepper ---------- */
  function go(n) {
    for (var i = 1; i <= 5; i++) {
      $("s" + i).classList.toggle("active", i === n);
    }
    var items = $("steps").children;
    for (var j = 0; j < items.length; j++) {
      items[j].className = j < n - 1 ? "done" : (j === n - 1 ? "cur" : "");
    }
    window.scrollTo(0, 0);
  }

  /* ---------- Calculation (pure function, easy to test) ---------- */
  function computeResult(start, today, day, acHours, geyserMin, notSure) {
    var units = today - start;
    var perDay = units / day;
    var projected = perDay * CONFIG.cycleDays;

    var ac = acHours * CONFIG.acKw * CONFIG.acDuty;
    var geyser = (geyserMin / 60) * CONFIG.geyserKw;
    var fridge = 24 * CONFIG.fridgeKw * CONFIG.fridgeDuty;
    var named = ac + geyser + fridge,
      scaled = false;
    if (named > perDay) { // answers add up to more than the real units: scale down
      var k = perDay / named;
      ac *= k;
      geyser *= k;
      fridge *= k;
      named = perDay;
      scaled = true;
    }
    var other = perDay - named; // whatever the named appliances do not explain
    var spread = notSure ? CONFIG.rangeUnsure : CONFIG.rangeNormal;
    var items = [
      ["AC", ac],
      ["Geyser", geyser],
      ["Fridge", fridge],
      ["Other", other]
    ].map(function(p) {
      return {
        label: p[0],
        est: p[1],
        lo: Math.max(0, p[1] * (1 - spread)),
        hi: p[1] * (1 + spread)
      };
    });
    var crossDay = projected > CONFIG.slabTop ? Math.ceil(CONFIG.slabTop / perDay) : null;
    return {
      units: units,
      day: day,
      perDay: perDay,
      projected: projected,
      items: items,
      scaled: scaled,
      crossDay: crossDay
    };
  }

  /* ---------- Rendering the result screen ---------- */
  function renderResult(r) {
    $("uSoFar").textContent = r.units;
    $("dShow").textContent = r.day;
    $("uProj").textContent = "\u2248 " + Math.round(r.projected);

    var title, body;
    if (r.projected > CONFIG.slabTop) {
      title = "Next slab is close";
      body = "At this pace you pass " + CONFIG.slabTop + " units around day " + r.crossDay + ". Sample slabs: up to 100, 101 to 300, 301 to 400, above 400.";
    } else if (r.projected > CONFIG.slabTop * 0.9) {
      title = "Close to the " + CONFIG.slabTop + "-unit slab";
      body = "Projected " + Math.round(r.projected) + " units. A little extra use could push you over.";
    } else {
      title = "Within your current slab";
      body = "Projected " + Math.round(r.projected) + " units, below " + CONFIG.slabTop + " (sample tariff).";
    }
    $("slabT").textContent = title;
    $("slabB").textContent = body;
    $("mkNow").style.left = clamp(r.units / CONFIG.gaugeMax * 100, 4, 96) + "%";
    $("mkProj").style.left = clamp(r.projected / CONFIG.gaugeMax * 100, 4, 96) + "%";

    var maxv = 0.1,
      i;
    for (i = 0; i < r.items.length; i++) {
      maxv = Math.max(maxv, r.items[i].hi);
    }
    var html = "";
    for (i = 0; i < r.items.length; i++) {
      var it = r.items[i];
      html += "<div class=\"r\">" +
        "<svg class=\"ic\" aria-hidden=\"true\"><use href=\"#" + ICONS[it.label] + "\"/></svg>" +
        "<div class=\"name\">" + it.label + "<span>about " + f1(it.lo) + " to " + f1(it.hi) + " units a day</span></div>" +
        "<div class=\"track\"><div class=\"core\" style=\"width:" + (it.lo / maxv * 100) + "%\"></div>" +
        "<div class=\"rng\" style=\"left:" + (it.lo / maxv * 100) + "%;width:" + Math.max((it.hi - it.lo) / maxv * 100, 2) + "%\"></div></div></div>";
    }
    $("split").innerHTML = html;

    var note = "Ranges, not exact numbers. \u201cOther\u201d is whatever the readings show that your answers do not explain (lights, fans, standby)." +
      (r.scaled ? " Your answers added up to more than the real units, so they were scaled down." : "");
    if (state.role === "pg" && state.other === "yes") {
      note += " This meter also covers other loads, so the split may include them.";
    }
    if (state.role === "pg" && state.other === "unsure") {
      note += " You were not sure what else is on this meter, so the split may include shared loads.";
    }
    $("splitNote").textContent = note;
  }

  /* V2: shared PG users pay a flat rate, so no slab gauge */
  function showCost() {
    var rate = parseFloat($("rate").value);
    $("cost").textContent = rate > 0 && state.result ?
      "About \u20b9" + Math.round(rate * state.result.projected) + " by month end for the whole sub-meter, not necessarily your share." :
      "Enter the rate to estimate the cost.";
  }

  /* ---------- Events ---------- */
  document.addEventListener("click", function(e) { // all chip groups
    var chip = e.target.closest(".chip[data-v]");
    if (!chip) {
      return;
    }
    var group = chip.parentNode,
      key = group.getAttribute("data-key");
    if (!key) {
      return;
    }
    state[key] = chip.getAttribute("data-v");
    if (key === "ac" || key === "gy") {
      state.notSure = false;
      show("err3", false);
    }
    setChips(group, state[key]);
  });

  $("start").onclick = function() {
    state.role = document.querySelector("input[name=role]:checked").value;
    show("pgQ", state.role === "pg");
    go(2);
  };

  $("sample").onclick = function() {
    $("startR").value = "03914";
    $("todayR").value = "04128";
    $("dayN").value = "15";
    show("err2", false);
  };
  $("photoBtn").onclick = function() {
    show("photoPanel", true);
  };
  $("rate").oninput = showCost;

  $("to3").onclick = function() {
    var a = num("startR"),
      b = num("todayR"),
      d = num("dayN");
    if (isNaN(a) || isNaN(b) || isNaN(d)) {
      message("err2", "Some details are missing", "Enter both readings and the days since your last bill, or tap \u201cUse sample readings\u201d.");
      return;
    }
    if (d < 1 || d > CONFIG.cycleDays) {
      message("err2", "Check the days", "Enter a number from 1 to " + CONFIG.cycleDays + ".");
      return;
    }
    if (b < a) { // unexpected situation: lower reading
      message("err2", "Lower than the start reading",
        "Today\u2019s reading (" + pad(b) + ") is lower than the start reading (" + pad(a) + "). Check the digits?" +
        "<div class=\"row\"><button class=\"btn ghost\" id=\"fix\" type=\"button\">Fix it</button>" +
        "<button class=\"btn ghost\" id=\"usePhoto\" type=\"button\">Use photo</button></div>");
      $("fix").onclick = function() {
        show("err2", false);
        $("todayR").focus();
        $("todayR").select();
      };
      $("usePhoto").onclick = function() {
        show("photoPanel", true);
        show("err2", false);
        $("todayR").focus();
      };
      return;
    }
    if (b === a) {
      message("err2", "No units used yet", "Both readings are the same. If this is the first day, check again tomorrow.");
      return;
    }
    show("err2", false);
    go(3);
  };

  $("dontKnow").onclick = function() { // unexpected situation: hours unknown
    state.ac = CONFIG.defaultAcHours;
    state.gy = CONFIG.defaultGeyserMin;
    state.notSure = true;
    setChips(document.querySelector("[data-key=ac]"), state.ac);
    setChips(document.querySelector("[data-key=gy]"), state.gy);
    message("err3", "Using typical defaults", "AC all night and 30 minutes of geyser. The result will show a wider range.");
  };

  $("check").onclick = function() {
    if (state.ac === null || state.gy === null) {
      message("err3", "Pick an answer for each", "Tap the closest AC and geyser options, or choose \u201cI don\u2019t know the hours\u201d.");
      return;
    }
    state.result = computeResult(num("startR"), num("todayR"), num("dayN"), parseFloat(state.ac), parseFloat(state.gy), state.notSure);
    renderResult(state.result);
    show("slab", state.role !== "pg");
    show("rateCard", state.role === "pg");
    showCost();
    go(4);
  };

  $("to5").onclick = function() {
    go(5);
  };

  $("save").onclick = function() {
    var change = document.querySelector("input[name=chg]:checked").value;
    $("savedT").textContent = "Re-check set for day " + state.re;
    $("savedB").textContent = "Your one change: " + change + ". On day " + state.re + " we will compare your pace before and after. Saved on this phone only.";
    show("saved", true);
    $("save").classList.add("hide");
  };

  $("compare").onclick = function() { // unexpected situation: estimate differs from bill
    var actual = num("actual");
    if (isNaN(actual) || actual <= 0) {
      message("cmp", "Enter the billed units", "Type a number from your bill.");
      return;
    }
    var gap = Math.round(state.result.projected - actual),
      pct = Math.abs(gap) / actual * 100;
    var verdict = pct <= 10 ? "Close enough to trust the page." : "The estimate was off by more than 10%. Next time, adjust the hours or check the tariff slabs.";
    message("cmp", "Estimate " + Math.round(state.result.projected) + " vs actual " + actual + " units",
      "Gap of about " + Math.abs(gap) + " units (" + Math.round(pct) + "%). " + verdict);
  };

  $("reset").onclick = function() {
    state.ac = null;
    state.gy = null;
    state.other = null;
    state.notSure = false;
    state.re = "22";
    state.result = null;
    ["startR", "todayR", "dayN", "actual", "rate"].forEach(function(id) {
      $(id).value = "";
    });
    ["err2", "err3", "photoPanel", "cmp", "saved", "pgQ"].forEach(function(id) {
      show(id, false);
    });
    $("save").classList.remove("hide");
    var chips = document.querySelectorAll(".chip[data-v]");
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute("aria-pressed", "false");
    }
    setChips(document.querySelector("[data-key=re]"), "22");
    document.querySelector("input[name=role][value=family]").checked = true;
    go(1);
  };
})();