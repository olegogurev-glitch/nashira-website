/* Nashira Spor Kulübü — site scripts
   - language switching (TR / EN / RU, Turkish is the main one)
   - header / mobile menu / reveal animations
   - court plan drawing
   - opening hours and court price, read from the club's settings
   - booking calendar: the request goes to the club on WhatsApp
*/
(function () {
  "use strict";

  /* ---------- Club settings (edit here) ----------
     openHour, closeHour and courtPrice are changed by the owner on the admin/ page. The values here are only
     what the site shows if the club's settings can't be read and this visitor has never seen them. */
  var CONFIG = {
    courts: 6,
    openHour: 7,        // first slot starts 07:00
    closeHour: 24,      // last slot ends at midnight
    courtPrice: 600,    // ₺ per court-hour, any time of day
    litFrom: 17,        // floodlights from 17:00 (moon icon only, the price is the same)
    daysAhead: 14,
    currency: "₺",
    whatsapp: "905072412021", // club WhatsApp number, digits only (booking requests + enquiries go here)
    // Supabase project "nashira" keeps the settings. The publishable key is meant to be public: it can only read them.
    supabaseUrl: "https://gzjxurmktrmkuzigqyzw.supabase.co",
    supabaseKey: "sb_publishable_BuzObh35eGZHFIcRI90yjg_gItnijrf"
  };

  var STORE_KEY = "nashira-bookings-v1";
  var LANG_KEY = "nashira-lang";
  var SETTINGS_KEY = "nashira-settings";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Language ---------- */
  var I18N = window.NASHIRA_I18N || { ui: { tr: {} } };
  var LANGS = ["tr", "en", "ru"];

  /* the site opens in Turkish; a visitor who chose another language, or came by a ?lang= link, keeps it on every page */
  function pickLang() {
    var q = new URLSearchParams(location.search).get("lang");
    try {
      if (LANGS.indexOf(q) > -1) localStorage.setItem(LANG_KEY, q);
      else q = localStorage.getItem(LANG_KEY);
    } catch (e) { /* storage blocked */ }
    return LANGS.indexOf(q) > -1 ? q : "tr";
  }
  var lang = pickLang();

  function t(key) {
    var ui = I18N.ui || {};
    var v = ui[lang] && ui[lang][key] != null ? ui[lang][key] : ui.tr && ui.tr[key];
    if (typeof v === "function") return v.apply(null, Array.prototype.slice.call(arguments, 1));
    return v != null ? v : key;
  }
  function locale() { return t("locale"); }

  var originals = new Map(); // element -> Turkish HTML written in the page
  var ATTRS = { content: new Map(), alt: new Map(), "aria-label": new Map(), title: new Map() }; // the same for data-i18n-alt etc.
  var rerenders = [];        // dynamic sections re-drawn on language change

  function applyLang() {
    document.documentElement.lang = lang;
    var dict = I18N[lang] || {};
    $$("[data-i18n]").forEach(function (el) {
      if (!originals.has(el)) originals.set(el, el.innerHTML);
      var v = dict[el.getAttribute("data-i18n")];
      el.innerHTML = v != null ? v : originals.get(el);
    });
    Object.keys(ATTRS).forEach(function (name) {
      $$("[data-i18n-" + name + "]").forEach(function (el) {
        if (!ATTRS[name].has(el)) ATTRS[name].set(el, el.getAttribute(name));
        var v = dict[el.getAttribute("data-i18n-" + name)];
        el.setAttribute(name, v != null ? v : ATTRS[name].get(el));
      });
    });
    $$("[data-price]").forEach(function (el) { el.textContent = money(CONFIG.courtPrice); });
    $$("[data-hours]").forEach(function (el) { el.textContent = hh(CONFIG.openHour) + " – " + hh(CONFIG.closeHour); });
    $$("[data-setlang]").forEach(function (b) {
      var on = b.getAttribute("data-setlang") === lang;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    rerenders.forEach(function (fn) { fn(); });
    document.documentElement.classList.remove("lang-wait");
  }

  function setLang(l) {
    if (LANGS.indexOf(l) < 0 || l === lang) return;
    lang = l;
    try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* storage blocked */ }
    if (history.replaceState) {
      var u = new URL(location.href);
      u.searchParams.set("lang", l);
      history.replaceState(null, "", u);
    }
    applyLang();
  }

  $$("[data-setlang]").forEach(function (b) {
    b.addEventListener("click", function () { setLang(b.getAttribute("data-setlang")); });
  });

  /* ---------- Helpers ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseKey(k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function hh(h) { return pad(h % 24) + ":00"; }
  function money(n) { return CONFIG.currency + n.toLocaleString(locale()); }
  function fmtDay(d, opts) { return d.toLocaleDateString(locale(), opts); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }

  function loadMine() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); } catch (e) { return []; }
  }
  function saveMine(list) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  var mine = loadMine();

  function isMine(dk, court, hour) {
    return mine.some(function (b) { return b.date === dk && b.court === court && b.hour === hour; });
  }

  /* the time at the club right now (Turkey, UTC+3 all year), whatever the visitor's own time zone is */
  function clubNow() { return new Date(Date.now() + (180 + new Date().getTimezoneOffset()) * 60000); }
  function isPast(dk, hour) {
    var now = clubNow();
    return dk === dateKey(now) && hour <= now.getHours();
  }
  /* the site doesn't know which courts are taken: every open hour can be requested, the club answers on WhatsApp */
  function status(dk, court, hour) {
    if (isMine(dk, court, hour)) return "mine";
    return isPast(dk, hour) || hour < CONFIG.openHour || hour >= CONFIG.closeHour ? "past" : "free";
  }

  /* ---------- Opening hours and court price, set by the owner on the admin/ page ---------- */
  function applySettings(s) {
    var open = s ? +s.open_hour : NaN, close = s ? +s.close_hour : NaN, price = s ? +s.court_price : NaN;
    if (!(open >= 0 && close > open && close <= 24 && price > 0)) return false;
    CONFIG.openHour = open; CONFIG.closeHour = close; CONFIG.courtPrice = price;
    // the hours Google reads
    var ld = $('script[type="application/ld+json"]');
    if (ld) {
      var club = JSON.parse(ld.textContent), hours = club.openingHoursSpecification[0];
      hours.opens = hh(open);
      hours.closes = close === 24 ? "23:59" : hh(close);
      ld.textContent = JSON.stringify(club);
    }
    return true;
  }
  /* until the settings arrive on a first visit the calendar stays pale, so nobody picks an hour that is about to go */
  function setLoading(on) {
    document.documentElement.classList.toggle("times-loading", on);
    if (on) setTimeout(function () { setLoading(false); }, 5000);
  }
  /* the settings from the last visit are used at once, then checked against the club's */
  function loadSettings() {
    var saved = null;
    try { saved = localStorage.getItem(SETTINGS_KEY); } catch (e) { /* storage blocked */ }
    try { if (!applySettings(JSON.parse(saved))) saved = null; } catch (e) { saved = null; }
    if (!saved) setLoading(true);
    fetch(CONFIG.supabaseUrl + "/rest/v1/club_settings?select=open_hour,close_hour,court_price", {
      headers: { apikey: CONFIG.supabaseKey }
    }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      var fresh = JSON.stringify(rows[0] || null);
      if (fresh === saved || !applySettings(rows[0])) return;
      try { localStorage.setItem(SETTINGS_KEY, fresh); } catch (e) { /* storage blocked */ }
      applyLang();
    }).catch(function () { /* no connection: the page keeps what it has */ }).then(function () { setLoading(false); });
  }
  if ($("[data-hours], [data-price]")) loadSettings();

  /* ---------- Map labels follow the site language ---------- */
  var mapFrame = $(".map-frame iframe");
  if (mapFrame) {
    rerenders.push(function () {
      var u = new URL(mapFrame.getAttribute("src"), location.href);
      if (u.searchParams.get("hl") === lang) return;
      u.searchParams.set("hl", lang);
      mapFrame.setAttribute("src", u.toString());
    });
  }

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(msg) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3200);
  }

  /* ---------- What to correct, written right under the field ---------- */
  function checkField(input, ok, key) {
    var box = input.closest(".field, .consent"), id = input.id + "Msg", msg = $("#" + id);
    box.classList.toggle("err", !ok);
    if (ok) {
      if (msg) msg.remove();
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
      return true;
    }
    if (!msg) {
      msg = document.createElement("small");
      msg.id = id;
      msg.className = "err-msg";
      box.appendChild(msg);
      // the note goes away as soon as the visitor starts correcting the field
      input.addEventListener("input", function () { checkField(input, true); }, { once: true });
    }
    msg.textContent = t(key);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", id);
    return false;
  }
  function goodPhone(v) { return /^\+?[0-9 ()-]{7,20}$/.test(v.trim()) && v.replace(/\D/g, "").length >= 7; }
  /* checks are [field, is it fine, message]; true when all are fine, otherwise the first wrong field gets the cursor */
  function checkForm(checks) {
    var bad = checks.filter(function (c) { return !checkField(c[0], c[1], c[2]); });
    if (bad.length) bad[0][0].focus();
    return !bad.length;
  }

  /* ---------- Header & menu ---------- */
  var header = $("#header");
  function onScroll() {
    if (header && !header.classList.contains("solid")) header.classList.toggle("scrolled", window.scrollY > 40);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  var burger = $("#burger");
  if (burger) {
    burger.addEventListener("click", function () {
      var open = document.body.classList.toggle("menu-open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
    });
    $$("#nav a").forEach(function (a) {
      a.addEventListener("click", function () {
        document.body.classList.remove("menu-open");
        burger.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* ---------- Reveal on scroll ---------- */
  var reveals = $$(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }

  $$(".year").forEach(function (el) { el.textContent = new Date().getFullYear(); });

  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Header video (loads only when it can play; poster otherwise) ---------- */
  var heroVideo = $(".hero-video"), videoToggle = $("#videoToggle");
  if (heroVideo) {
    var net = navigator.connection || {};
    // data saver or a slow connection: the still picture is shown instead of a 4-5 MB video
    if (calm || net.saveData || /2g|3g/.test(net.effectiveType || "")) {
      heroVideo.removeAttribute("autoplay");
    } else {
      // Upright screens (phones, iPad portrait) get a full-resolution upright crop;
      // HEVC where the browser plays it (smaller at the same sharpness), H.264 otherwise
      var tall = window.innerWidth / window.innerHeight < 0.8;
      var hevc = heroVideo.canPlayType('video/mp4; codecs="hvc1"') !== "";
      heroVideo.poster = "assets/video/hero-poster-" + (tall ? "tall" : "wide") + ".jpg";
      heroVideo.src = heroVideo.getAttribute(tall ? "data-tall" : "data-wide") + (hevc ? "-hevc" : "") + ".mp4";
      heroVideo.preload = "auto";
      var userPaused = false;
      var labelToggle = function () {
        if (!videoToggle) return;
        videoToggle.classList.toggle("paused", heroVideo.paused);
        videoToggle.setAttribute("aria-label", t(heroVideo.paused ? "videoPlay" : "videoPause"));
      };
      var tryPlay = function () {
        var p = heroVideo.play();
        if (p && p.catch) p.catch(function () { labelToggle(); });
      };
      heroVideo.addEventListener("playing", function () { heroVideo.classList.add("on"); labelToggle(); });
      heroVideo.addEventListener("pause", labelToggle);
      tryPlay();
      if (videoToggle) {
        videoToggle.hidden = false;
        videoToggle.addEventListener("click", function () {
          if (heroVideo.paused) { userPaused = false; tryPlay(); }
          else { userPaused = true; heroVideo.pause(); }
        });
        rerenders.push(labelToggle);
      }
      // Pause while scrolled out of view to save battery
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (es) {
          es.forEach(function (e) {
            if (e.isIntersecting) { if (!userPaused) tryPlay(); }
            else if (!heroVideo.paused) heroVideo.pause();
          });
        }).observe(heroVideo);
      }
    }
  }

  /* ---------- Sticky "Book a court" bar on phones ---------- */
  var mobileCta = $("#mobileCta");
  if (mobileCta) {
    var heroEl = $(".hero");
    var toggleCta = function () {
      var past = window.scrollY > (heroEl ? heroEl.offsetHeight * 0.6 : 400);
      var nearEnd = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 160;
      mobileCta.classList.toggle("show", past && !nearEnd);
    };
    window.addEventListener("scroll", toggleCta, { passive: true });
    toggleCta();
  }

  /* ---------- "Pick a time" teaser: the next open hours ---------- */
  var todayRows = $("#todayRows");
  if (todayRows) {
    rerenders.push(function drawToday() {
      var now = clubNow();
      var isTmrw = now.getHours() >= CONFIG.closeHour - 1;
      var day = isTmrw ? addDays(now, 1) : now;
      var dk = dateKey(day);
      $("#todayTitle").textContent = t("pickTime");
      $("#todayLabel").textContent = (isTmrw ? t("tomorrow") : t("today")) + " · " + fmtDay(day, { weekday: "short", day: "numeric", month: "short" });
      // the next hours of the day
      var html = "", shown = 0;
      for (var h = CONFIG.openHour; h < CONFIG.closeHour && shown < 12; h++) {
        if (isPast(dk, h)) continue;
        shown++;
        html += '<a href="booking.html?date=' + dk + "&hour=" + h + '"><b>' + hh(h) + "</b></a>";
      }
      todayRows.innerHTML = html;
    });
  }

  /* ---------- Google reviews ---------- */
  var reviewGrid = $("#reviewGrid");
  if (reviewGrid && window.NASHIRA_REVIEWS) {
    rerenders.push(function drawReviews() {
      $$(".review-card", reviewGrid).forEach(function (el) { el.remove(); });
      window.NASHIRA_REVIEWS.forEach(function (r, i) {
        var text = r.text[lang] || r.text[r.lang];
        var note = lang === r.lang || !r.text[lang] ? t("googleReview") : t("translatedFrom", r.lang);
        var fig = document.createElement("figure");
        fig.className = "review-card reveal in";
        fig.innerHTML =
          '<div class="stars" role="img" aria-label="' + r.rating + ' / 5">' + "★★★★★".slice(0, r.rating) + "</div>" +
          "<blockquote>" + esc(text) + "</blockquote>" +
          '<figcaption><span class="avatar" aria-hidden="true">' + esc(r.name.charAt(0)) + "</span>" +
          "<span><b>" + esc(r.name) + "</b><small>" + note + "</small></span></figcaption>";
        reviewGrid.appendChild(fig);
      });
    });
  }

  /* ---------- "Request the price": opens WhatsApp with the programme's name already written ---------- */
  var asks = $$("[data-ask]");
  if (asks.length) {
    rerenders.push(function () {
      asks.forEach(function (a) {
        var title = $('[data-i18n="' + a.getAttribute("data-ask") + '"]').textContent.trim();
        a.href = "https://wa.me/" + CONFIG.whatsapp + "?text=" + encodeURIComponent(t("askPrice", title));
        a.setAttribute("aria-label", $("span", a).textContent.trim() + ": " + title);
      });
    });
  }

  /* while a window is open the page behind it can't be reached with the keyboard */
  function holdPage(win, on) {
    [].forEach.call(document.body.children, function (el) {
      if (el !== win && el.id !== "toast" && el.tagName !== "SCRIPT") el.inert = on;
    });
  }

  /* ---------- Coach details open when a portrait is tapped ---------- */
  var coachModal = $("#coachModal");
  if (coachModal) {
    var coachFocus = null;
    var closeCoach = function () {
      if (!coachModal.classList.contains("open")) return;
      coachModal.classList.remove("open");
      holdPage(coachModal, false);
      document.body.style.overflow = "";
      if (coachFocus) coachFocus.focus();
    };
    $$(".coach-open").forEach(function (b) {
      b.addEventListener("click", function () {
        var tile = b.closest(".coach-tile"), img = $("img", tile).cloneNode();
        img.sizes = "(max-width: 620px) 92vw, 320px";
        $("#coachPhoto").innerHTML = "";
        $("#coachPhoto").appendChild(img);
        $("#coachRole").textContent = $(".role", tile).textContent;
        $("#coachName").textContent = b.textContent;
        $("#coachMore").innerHTML = $(".coach-more", tile).innerHTML;
        var book = $("#coachBook"), link = tile.getAttribute("data-book");
        book.hidden = !link;   // the fitness coach is not in the lesson form
        if (link) book.href = link;
        coachFocus = b;
        coachModal.classList.add("open");
        holdPage(coachModal, true);
        $(".coach-card").scrollTop = 0;
        document.body.style.overflow = "hidden";
        $("#coachClose").focus();
      });
    });
    $("#coachClose").addEventListener("click", closeCoach);
    coachModal.addEventListener("click", function (e) { if (e.target === coachModal) closeCoach(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeCoach(); });
  }

  /* ---------- Enquiry form → WhatsApp ---------- */
  var enq = $("#enquiry");
  if (enq) {
    var WA_NUMBER = CONFIG.whatsapp;
    var enqForm = $("#enqForm"), enqDone = $("#enqDone"), enqLastFocus = null;
    var ageField = $("#eAgeField");
    var syncAge = function () {
      var c = $('input[name="eFor"]:checked');
      ageField.hidden = !c || c.value !== "child";
    };
    var openEnq = function (interest) {
      enqLastFocus = document.activeElement;
      enqForm.hidden = false; enqDone.hidden = true;
      $(".enquiry-card").scrollTop = 0;
      if (interest && $('#eInterest option[value="' + interest + '"]')) $("#eInterest").value = interest;
      if (interest === "junior") $('input[name="eFor"][value="child"]').checked = true;
      syncAge();
      enq.classList.add("open");
      holdPage(enq, true);
      document.body.style.overflow = "hidden";
      setTimeout(function () { $("#eInterest").focus(); }, 60);
    };
    var closeEnq = function () {
      enq.classList.remove("open");
      holdPage(enq, false);
      document.body.style.overflow = "";
      if (enqLastFocus && enqLastFocus.focus) enqLastFocus.focus();
    };
    $$("[data-enquire]").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); openEnq(b.getAttribute("data-enquire")); });
    });
    $("#enqClose").addEventListener("click", closeEnq);
    $("#enqDoneClose").addEventListener("click", closeEnq);
    enq.addEventListener("click", function (e) { if (e.target === enq) closeEnq(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && enq.classList.contains("open")) closeEnq(); });
    $$('input[name="eFor"]').forEach(function (r) { r.addEventListener("change", syncAge); });
    $("#eInterest").addEventListener("change", function () {
      if (this.value === "junior") { $('input[name="eFor"][value="child"]').checked = true; syncAge(); }
    });

    var labelOf = function (id) { var l = $('label[for="' + id + '"]'); return l ? l.textContent.trim() : ""; };
    var legendOf = function (name) {
      var i = $('input[name="' + name + '"]');
      var lg = i && i.closest("fieldset") && $("legend", i.closest("fieldset"));
      return lg ? lg.textContent.trim() : "";
    };
    var chipText = function (input) { return input.nextElementSibling.textContent.trim(); };

    enqForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#eName"), phone = $("#ePhone"), consent = $("#eConsent");
      if (!checkForm([
        [name, name.value.trim().length > 1, "errName"],
        [phone, goodPhone(phone.value), "errPhone"],
        [consent, consent.checked, "errConsent"]
      ])) return;

      var sel = $("#eInterest");
      var who = $('input[name="eFor"]:checked'), level = $('input[name="eLevel"]:checked');
      var lines = [t("enqHello"), ""];
      lines.push(labelOf("eInterest") + ": " + sel.options[sel.selectedIndex].text.trim());
      lines.push(legendOf("eFor") + ": " + chipText(who) + (who.value === "child" && $("#eAge").value ? " (" + labelOf("eAge") + ": " + $("#eAge").value + ")" : ""));
      lines.push(legendOf("eLevel") + ": " + chipText(level));
      lines.push(labelOf("eName") + ": " + name.value.trim());
      lines.push(labelOf("ePhone") + ": " + phone.value.trim());
      if ($("#eMsg").value.trim()) lines.push("", $("#eMsg").value.trim());

      var url = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(lines.join("\n"));
      $("#enqRetry").href = url;
      $("#enqDoneTitle").textContent = t("enqThanks", name.value.trim().split(" ")[0]);
      window.open(url, "_blank", "noopener");

      enqForm.hidden = true; enqDone.hidden = false;
      $(".enquiry-card").scrollTop = 0;
      enqForm.reset(); syncAge();
      $("#enqDoneClose").focus();
    });
  }

  /* ---------- Booking calendar ---------- */
  var grid = $("#slotGrid");
  if (grid) initBooking();

  function initBooking() {
    var today = clubNow(); today.setHours(0, 0, 0, 0);
    var days = [];
    for (var di = 0; di < CONFIG.daysAhead; di++) days.push(addDays(today, di));
    // after the last slot has started, open on tomorrow
    var dayIdx = clubNow().getHours() >= CONFIG.closeHour - 1 ? 1 : 0;
    var selected = {}; // "date|court|hour" -> {date, court, hour}

    var params = new URLSearchParams(location.search);
    var pDate = params.get("date"), pCourt = +params.get("court"), pHour = +params.get("hour");
    if (pDate) days.forEach(function (d, i) { if (dateKey(d) === pDate) dayIdx = i; });

    /* booking type: court hire, private lesson (court + coach) or free trial lesson (one slot, no charge) */
    var TYPES = ["court", "lesson", "trial"];
    var bookType = TYPES.indexOf(params.get("type")) > -1 ? params.get("type") : "court";
    var bookingSection = $(".booking"), typeTabs = $("#typeTabs");
    // only court hire shows a price; the club gives lesson prices on request
    function slotLabel() { return bookType === "trial" ? t("freeLabel") : money(CONFIG.courtPrice); }
    function totalLabel(items) { return bookType === "trial" ? t("freeLabel") : bookType === "lesson" ? "" : money(courtTotal(items)); }
    function itemTitle(s) {
      var head = bookType === "lesson" ? t("lessonShort") : bookType === "trial" ? t("trialShort") : t("court") + " " + s.court;
      return head + " · " + hh(s.hour) + "–" + hh(s.hour + 1);
    }
    function slotKey(s) { return s.date + "|" + s.court + "|" + s.hour; }
    /* the first court this visitor has not asked for yet at this hour */
    function pickCourt(dk, h) {
      for (var c = 1; c <= CONFIG.courts; c++) if (status(dk, c, h) === "free" && !selected[dk + "|" + c + "|" + h]) return c;
      return 0;
    }
    function selectedAt(dk, h) { return selArray().filter(function (s) { return s.date === dk && s.hour === h; })[0]; }
    /* a chosen time has passed, or the opening hours changed, while the page was open */
    function checkSelected() {
      var lost = false;
      selArray().forEach(function (s) {
        if (status(s.date, s.court, s.hour) === "free") return;
        delete selected[slotKey(s)];
        lost = true;
      });
      if (lost) toast(t("slotGone"));
    }
    /* links like booking.html?type=lesson&coach=Musa Yüce choose the coach in the form */
    [].forEach.call($("#fCoach").options, function (o) { if (o.value === params.get("coach")) o.selected = true; });
    $("#fCoach").addEventListener("change", renderType);
    function renderType() {
      if (bookingSection) bookingSection.setAttribute("data-type", bookType);
      if (typeTabs) $$("button", typeTabs).forEach(function (b) {
        var on = b.getAttribute("data-type") === bookType;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      var page = t("page")[bookType];
      $("#bkCrumb").textContent = $("#bkTitle").textContent = page.title;
      var coach = $("#fCoach");
      $("#bkLead").textContent = (bookType === "lesson" && coach.selectedIndex > 0 ? t("withCoach", coach.value) + " " : "") + page.lead.replace("{price}", money(CONFIG.courtPrice));
      document.title = page.title + " — Nashira Spor Kulübü, " + t("city");
    }

    var strip = $("#dateStrip");
    function renderDates() {
      strip.innerHTML = days.map(function (d, i) {
        var label = i === 0 ? t("todayShort") : i === 1 ? t("tomorrowShort") : fmtDay(d, { weekday: "short" });
        return '<button class="date-chip' + (i === dayIdx ? " on" : "") + '" data-i="' + i + '" aria-pressed="' + (i === dayIdx) + '">' +
          "<small>" + label + "</small><strong>" + d.getDate() + "</strong><span>" + fmtDay(d, { month: "short" }) + "</span></button>";
      }).join("");
      var on = $(".date-chip.on", strip);
      if (!on) return;
      // move the row only when the chosen day is out of sight, and never stop half-way through a day
      var left = on.offsetLeft - strip.offsetLeft - 2, view = strip.clientWidth;
      if (left < strip.scrollLeft - 4 || left + on.offsetWidth > strip.scrollLeft + view) strip.scrollLeft = left;
    }
    strip.addEventListener("click", function (e) {
      var b = e.target.closest(".date-chip");
      if (!b) return;
      dayIdx = +b.getAttribute("data-i");
      renderDates(); renderGrid();
    });
    $("#datePrev").addEventListener("click", function () { strip.scrollLeft -= strip.clientWidth; });
    $("#dateNext").addEventListener("click", function () { strip.scrollLeft += strip.clientWidth; });

    var moon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';

    function renderGrid() {
      var dk = dateKey(days[dayIdx]);
      var html = '<div class="gh">' + t("time") + "</div>";
      for (var c = 1; c <= CONFIG.courts; c++) html += '<div class="gh">' + t("court") + "<b>" + c + "</b></div>";
      for (var h = CONFIG.openHour; h < CONFIG.closeHour; h++) {
        html += '<div class="gt">' + (h >= CONFIG.litFrom ? moon : "") + hh(h) + "</div>";
        for (var c2 = 1; c2 <= CONFIG.courts; c2++) {
          var st = status(dk, c2, h), key = dk + "|" + c2 + "|" + h;
          var isSel = !!selected[key];
          var label = t("court") + " " + c2 + ", " + hh(h) + " – " +
            (st === "free" ? t("available") + (bookType === "lesson" ? "" : ", " + slotLabel()) : st === "mine" ? t("yourBooking") : t("unavailable"));
          html += '<button class="slot ' + st + (isSel ? " sel" : "") + '" data-c="' + c2 + '" data-h="' + h + '"' +
            (st !== "free" ? " disabled" : "") + ' aria-pressed="' + isSel + '" aria-label="' + label + '">' +
            (st === "free" ? '<span class="p" aria-hidden="true">' + (isSel ? "✓" : "+") + "</span>" : st === "mine" ? t("yours") : "") +   // one price for every hour: it is written under the table
            "</button>";
        }
      }
      grid.innerHTML = html;
      $("#dayTitle").textContent = fmtDay(days[dayIdx], { weekday: "long", day: "numeric", month: "long" });
      renderList(dk);
      renderHours(dk);
    }

    /* lessons and trials: the day's hours in three groups */
    var hourGrid = $("#hourGrid");
    var PARTS = [["morning", 0, 12], ["afternoon", 12, 17], ["evening", 17, 24]];
    function renderHours(dk) {
      hourGrid.innerHTML = PARTS.map(function (p) {
        var html = "";
        for (var h = Math.max(p[1], CONFIG.openHour); h < Math.min(p[2], CONFIG.closeHour); h++) {
          if (isPast(dk, h)) continue;
          var asked = mine.some(function (b) { return b.date === dk && b.hour === h; });
          var st = asked ? "mine" : "free", isSel = !!selectedAt(dk, h);
          html += '<button type="button" class="hour ' + st + (isSel ? " sel" : "") + '" data-h="' + h + '"' + (asked ? " disabled" : "") +
            ' aria-pressed="' + isSel + '">' + hh(h) + (asked ? "<small>" + t("yours") + "</small>" : "") + "</button>";
        }
        return html ? "<h4>" + t(p[0]) + '</h4><div class="hours">' + html + "</div>" : "";
      }).join("");
    }
    hourGrid.addEventListener("click", function (e) {
      var b = e.target.closest(".hour.free");
      if (!b) return;
      var h = +b.getAttribute("data-h"), dk = dateKey(days[dayIdx]), was = selectedAt(dk, h);
      if (was) delete selected[slotKey(was)];
      else {
        if (bookType === "trial") selected = {};
        var s = { date: dk, court: pickCourt(dk, h), hour: h };
        if (s.court) selected[slotKey(s)] = s;
      }
      renderGrid(); renderSummary();
    });

    /* phones: "by time" (pick an hour, then a court) or "by court" (pick a court, then its hours) */
    var courtTabs = $("#courtTabs"), slotList = $("#slotList"), viewToggle = $("#viewToggle");
    var listCourt = pCourt >= 1 && pCourt <= CONFIG.courts ? pCourt : 1;
    var listMode = pCourt ? "court" : "time";
    var listHour = pHour >= CONFIG.openHour && pHour < CONFIG.closeHour ? pHour : null;
    function renderList(dk) {
      if (!slotList) return;
      if (viewToggle) $$("button", viewToggle).forEach(function (b) {
        var on = b.getAttribute("data-view") === listMode;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      if (listMode === "time") return renderByTime(dk);
      var tabs = "";
      for (var c = 1; c <= CONFIG.courts; c++) {
        tabs += '<button class="court-tab' + (c === listCourt ? " on" : "") + '" data-court="' + c + '" aria-pressed="' + (c === listCourt) + '">' +
          t("court") + " " + c + "</button>";
      }
      courtTabs.innerHTML = tabs;
      var html = "";
      for (var h2 = CONFIG.openHour; h2 < CONFIG.closeHour; h2++) {
        var st = status(dk, listCourt, h2), isSel = !!selected[dk + "|" + listCourt + "|" + h2];
        if (st === "past") continue;
        html += '<button class="slot ' + st + (isSel ? " sel" : "") + '" data-c="' + listCourt + '" data-h="' + h2 + '"' +
          (st !== "free" ? " disabled" : "") + ' aria-pressed="' + isSel + '">' +
          "<b>" + (h2 >= CONFIG.litFrom ? moon : "") + hh(h2) + "</b>" +
          (st === "free" ? (isSel ? '<span class="p">✓</span>' : "") : '<span class="p">' + t("yours") + "</span>") + "</button>";
      }
      slotList.innerHTML = html;
    }
    function renderByTime(dk) {
      var hours = [];
      for (var h = CONFIG.openHour; h < CONFIG.closeHour; h++) if (!isPast(dk, h)) hours.push(h);
      if (listHour === null || hours.indexOf(listHour) < 0) {
        listHour = hours[0];
      }
      courtTabs.innerHTML = hours.map(function (h) {
        return '<button class="court-tab' + (h === listHour ? " on" : "") + '" data-hour="' + h + '" aria-pressed="' + (h === listHour) + '">' +
          (h >= CONFIG.litFrom ? moon : "") + hh(h) + "</button>";
      }).join("");
      var on = $(".court-tab.on", courtTabs);
      if (on) courtTabs.scrollLeft = on.offsetLeft - courtTabs.offsetLeft - 18;
      if (listHour == null) { slotList.innerHTML = ""; return; }
      var html = "";
      for (var c = 1; c <= CONFIG.courts; c++) {
        var st = status(dk, c, listHour), isSel = !!selected[dk + "|" + c + "|" + listHour];
        html += '<button class="slot ' + st + (isSel ? " sel" : "") + '" data-c="' + c + '" data-h="' + listHour + '"' +
          (st !== "free" ? " disabled" : "") + ' aria-pressed="' + isSel + '">' +
          "<b>" + t("court") + " " + c + "</b>" +
          (st === "free" ? (isSel ? '<span class="p">✓</span>' : "") : '<span class="p">' + t("yours") + "</span>") + "</button>";
      }
      slotList.innerHTML = html;
    }
    if (courtTabs) {
      courtTabs.addEventListener("click", function (e) {
        var b = e.target.closest(".court-tab");
        if (!b) return;
        if (b.hasAttribute("data-hour")) listHour = +b.getAttribute("data-hour");
        else listCourt = +b.getAttribute("data-court");
        renderList(dateKey(days[dayIdx]));
      });
    }
    if (viewToggle) {
      viewToggle.addEventListener("click", function (e) {
        var b = e.target.closest("[data-view]");
        if (!b || b.getAttribute("data-view") === listMode) return;
        listMode = b.getAttribute("data-view");
        renderList(dateKey(days[dayIdx]));
      });
    }

    function onSlot(e) {
      var b = e.target.closest(".slot.free");
      if (!b) return;
      var c = +b.getAttribute("data-c"), h = +b.getAttribute("data-h");
      var dk = dateKey(days[dayIdx]), key = dk + "|" + c + "|" + h;
      if (selected[key]) delete selected[key];
      else {
        if (bookType === "trial") selected = {};
        selected[key] = { date: dk, court: c, hour: h };
      }
      renderGrid(); renderSummary();
    }
    grid.addEventListener("click", onSlot);
    if (slotList) slotList.addEventListener("click", onSlot);

    if (typeTabs) {
      typeTabs.addEventListener("click", function (e) {
        var b = e.target.closest("[data-type]");
        if (!b || b.getAttribute("data-type") === bookType) return;
        bookType = b.getAttribute("data-type");
        // lessons and trials need one court per hour, a trial is a single hour
        if (bookType !== "court") {
          var had = selArray();
          selected = {};
          had.forEach(function (s) {
            if (selectedAt(s.date, s.hour) || (bookType === "trial" && selArray().length)) return;
            selected[slotKey(s)] = s;
          });
        }
        if (bookType === "trial") $$("#extras input").forEach(function (i) { i.checked = false; });
        if (history.replaceState) {
          var u = new URL(location.href);
          if (bookType === "court") u.searchParams.delete("type"); else u.searchParams.set("type", bookType);
          history.replaceState(null, "", u);
        }
        renderType(); renderGrid(); renderSummary();
      });
    }

    /* summary */
    var selList = $("#selList"), totalEl = $("#total"), confirmBtn = $("#confirmBtn");

    /* sticky "n hours · ₺total · Continue" bar while the summary is off screen (phones/tablets) */
    var bookBar = $("#bookBar"), summaryEl = $(".summary"), summaryInView = false;
    function isSummaryInView() {
      var r = summaryEl.getBoundingClientRect();
      return r.height > 0 && r.top < window.innerHeight * 0.6 && r.bottom > 140;
    }
    function updateBar() {
      var show = !!Object.keys(selected).length && !summaryInView;
      bookBar.classList.toggle("show", show);
      document.body.classList.toggle("bar-on", show);
    }
    if (bookBar && summaryEl) {
      var checkSummary = function () {
        var inView = isSummaryInView();
        if (inView !== summaryInView) { summaryInView = inView; updateBar(); }
      };
      window.addEventListener("scroll", checkSummary, { passive: true });
      window.addEventListener("resize", checkSummary);
      checkSummary();
      $("#bbGo").addEventListener("click", function () {
        summaryEl.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
      });
    }
    function selArray() {
      return Object.keys(selected).map(function (k) { return selected[k]; }).sort(function (a, b) {
        return a.date < b.date ? -1 : a.date > b.date ? 1 : a.hour - b.hour || a.court - b.court;
      });
    }
    function courtTotal(items) {
      return items.length * CONFIG.courtPrice;
    }
    function renderSummary() {
      var items = selArray();
      bookingSection.classList.toggle("has-sel", !!items.length);   // the form appears once a time is picked
      selList.innerHTML = items.map(function (s) {
        return "<li><div><b>" + itemTitle(s) + "</b><small>" +
          fmtDay(parseKey(s.date), { weekday: "short", day: "numeric", month: "short" }) + (s.hour >= CONFIG.litFrom ? " · " + t("floodlit") : "") +
          "</small></div><span>" + (bookType === "lesson" ? "" : slotLabel()) + '</span><button class="rm" data-k="' + slotKey(s) +
          '" aria-label="' + t("remove") + '">×</button></li>';
      }).join("");
      totalEl.textContent = totalLabel(items);
      if (bookBar) {
        $("#bbCount").textContent = bookType === "trial" ? t("trialShort") : t("barCount", items.length);
        $("#bbTotal").textContent = totalLabel(items);
        summaryInView = isSummaryInView();
        updateBar();
      }
      confirmBtn.disabled = !items.length;
      confirmBtn.textContent = bookType === "lesson" ? t("lessonN", items.length)
        : bookType === "trial" ? t("trialBtn") : t("confirmN", items.length);
    }
    selList.addEventListener("click", function (e) {
      var b = e.target.closest(".rm");
      if (!b) return;
      delete selected[b.getAttribute("data-k")];
      renderGrid(); renderSummary();
    });
    $$("#extras input").forEach(function (i) { i.addEventListener("change", renderSummary); });

    /* submit */
    var pending = null;   // the hours in the confirmation window, until the visitor opens WhatsApp
    $("#bookForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var items = selArray();
      if (!items.length) return;
      var name = $("#fName"), phone = $("#fPhone"), email = $("#fEmail");
      var mail = bookType === "trial" ? "" : email.value.trim();   // the trial form has no email field
      if (!checkForm([
        [name, name.value.trim().length > 1, "errName"],
        [phone, goodPhone(phone.value), "errPhone"],
        [email, !mail || /^\S+@\S+\.\S+$/.test(mail), "errEmail"]
      ])) return;

      var totalSum = courtTotal(items);

      /* The request goes to the club on WhatsApp; the club confirms it there. */
      var labelText = function (id) { return $('label[for="' + id + '"]').textContent.trim().replace(/\s*\(.*\)$/, "").replace(/\?$/, ""); };
      var extras = $$("#extras input:checked").map(function (i) {
        return $("span > span", i.parentNode).textContent.trim();
      });
      var optText = function (id) { var sel = $("#" + id); return sel.options[sel.selectedIndex].text.trim(); };
      var hello = bookType === "lesson" ? t("lessonHello") : bookType === "trial" ? t("trialHello") : t("bookHello");

      // what the visitor chose
      var details = [];
      if (bookType === "lesson") details.push(labelText("fCoach") + ": " + optText("fCoach"));
      if (bookType !== "court") {
        details.push(labelText("fFor") + ": " + optText("fFor"));
        details.push(labelText("fLevel") + ": " + optText("fLevel"));
      } else {
        details.push(labelText("fPlayers") + ": " + optText("fPlayers"));
      }
      if (extras.length && bookType !== "trial") details.push(t("extras") + ": " + extras.join(", "));
      if (mail) details.push(labelText("fEmail") + ": " + mail);

      var lines = [hello, ""];
      items.forEach(function (s) {
        lines.push("• " + fmtDay(parseKey(s.date), { weekday: "short", day: "numeric", month: "short" }) + " · " +
          hh(s.hour) + "–" + hh(s.hour + 1) + (bookType === "court" ? " · " + t("court") + " " + s.court + " · " + money(CONFIG.courtPrice) : ""));
      });
      lines.push("");
      details.forEach(function (l) { lines.push(l); });
      if (bookType === "court") lines.push(t("totalPay") + ": " + money(totalSum));
      if (bookType === "lesson") lines.push("", t("lessonAskPrice"));
      lines.push("", labelText("fName") + ": " + name.value.trim(), labelText("fPhone") + ": " + phone.value.trim());

      $("#mRetry").href = "https://wa.me/" + CONFIG.whatsapp + "?text=" + encodeURIComponent(lines.join("\n"));
      firstName = name.value.trim().split(" ")[0];
      setSent(false);
      $("#mTitle").textContent = t("mTitle", firstName);
      $("#mText").textContent = t("requestReady");
      $("#mList").innerHTML = items.map(function (s) {
        return "<li><span>" + fmtDay(parseKey(s.date), { weekday: "short", day: "numeric", month: "short" }) + " · " + hh(s.hour) +
          "</span><span>" + (bookType === "lesson" ? t("lessonShort") : bookType === "trial" ? t("trialShort") : t("court") + " " + s.court) + "</span></li>";
      }).join("") + (bookType === "court" ? "<li><span><b>" + t("totalPay") + "</b></span><span><b>" + money(totalSum) + "</b></span></li>" : "");
      // a lesson or trial has no court yet: the club chooses it
      pending = items.map(function (s) { return { date: s.date, court: bookType === "court" ? s.court : 0, hour: s.hour }; });
      openModal();
    });

    var modal = $("#modal"), firstName = "";
    /* before WhatsApp is opened the main button is "Send"; when the visitor comes back it is "Done" */
    function setSent(sent) {
      var wa = $("#mRetry"), done = $("#mClose");
      wa.textContent = t(sent ? "waAgain" : "waSend");
      wa.className = "btn " + (sent ? "btn-line" : "btn-gold");
      done.textContent = t(sent ? "done" : "close");
      done.className = "btn " + (sent ? "btn-navy" : "btn-line");
      if (!sent) return;
      $("#mTitle").textContent = t("mSent", firstName);
      $("#mText").textContent = t("mSentText");
      if (!pending) return;
      // only now are the hours marked "Requested"; closing the window without sending keeps the choice and the form
      mine = mine.concat(pending);
      saveMine(mine);   // kept in memory for this visit even if storage is blocked
      pending = null;
      selected = {};
      $("#bookForm").reset();
      $$("#extras input").forEach(function (i) { i.checked = false; });
      renderGrid(); renderSummary();
    }
    $("#mRetry").addEventListener("click", function () { setTimeout(function () { setSent(true); }, 700); });
    function openModal() { modal.classList.add("open"); holdPage(modal, true); $("#mRetry").focus(); }
    function closeModal() { modal.classList.remove("open"); holdPage(modal, false); }
    $("#mClose").addEventListener("click", closeModal);
    modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });

    /* preselect from links like booking.html?date=…&hour=18 (any free court) or …&court=3&hour=18 */
    if (pHour && pDate) {
      var dk0 = dateKey(days[dayIdx]), c0 = pCourt || pickCourt(dk0, pHour);
      if (c0 && status(dk0, c0, pHour) === "free") selected[dk0 + "|" + c0 + "|" + pHour] = { date: dk0, court: c0, hour: pHour };
    }

    rerenders.push(function () {
      if (dayIdx === 0 && clubNow().getHours() >= CONFIG.closeHour - 1) dayIdx = 1;
      checkSelected(); renderType(); renderDates(); renderGrid(); renderSummary();
    });

    if (pCourt) {
      setTimeout(function () {
        var target = $('.slot[data-c="' + pCourt + '"]' + (pHour ? '[data-h="' + pHour + '"]' : ""), grid);
        var sc = $(".slot-scroller");
        if (target && sc) sc.scrollLeft = Math.max(0, target.offsetLeft - 120);
      }, 50);
    }
  }

  /* ---------- Go ---------- */
  applyLang();
  if (grid || todayRows) {
    // hours that have passed go away while the page stays open
    var refresh = function () { if (!document.hidden) rerenders.forEach(function (fn) { fn(); }); };
    setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
  }
})();
