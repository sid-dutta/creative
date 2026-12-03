const root = document.documentElement;
root.classList.add("js");

const box = document.getElementById("lightbox");
const boxImg = document.getElementById("lb-img");
const boxCap = document.getElementById("lb-cap");
const boxVideo = document.getElementById("lb-video");   // only on the videography page

// Every photo, in page order. Copies made for the loop are never in this list.
// ".frame" is a frame on a film strip, ".photo" is a photo on the Photo page.
const originals = [...document.querySelectorAll(".frame, .photo")];
originals.forEach((frame, i) => (frame.querySelector(".frame-btn").dataset.i = i));

// ---------- 1. Film that drifts, and that you can move yourself ----------
// Each strip is a normal scrollable box. A loop below nudges it along slowly.
// Drag it, swipe it, or use a trackpad / Shift + wheel and your movement wins;
// a moment after you stop, the drift carries on from where you left it.
//
// The strip is cloned so there is always film on both sides. Whenever the scroll position
// gets a full set of photos away from the middle, it jumps back by exactly one set.
// Every set looks the same, so the jump is invisible.

const SPEED = 32;          // pixels per second: slow
const IDLE_MS = 1800;      // how long after you let go before the drift starts again
const PITCH_STEP = 32;     // sprocket holes repeat every 32px; one set must be a multiple of this to loop cleanly
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const strips = [...document.querySelectorAll(".strip")].map((el) => ({
  el,
  dir: el.classList.contains("reverse") ? -1 : 1,   // +1 moves the film left, -1 moves it right
  shift: 0,
  pos: 0,
  written: 0,
  idleUntil: 0,
  dragging: false,
  moved: false,
  startX: 0,
  startScroll: 0,
}));

function setPitch() {
  const w = window.innerWidth;
  const pitch = w <= 620 ? 288 : Math.min(448, Math.max(320, Math.round((w * 0.27) / PITCH_STEP) * PITCH_STEP));
  root.style.setProperty("--pitch", pitch + "px");
  return pitch;
}

function buildLoops() {
  const pitch = setPitch();
  strips.forEach((s) => {
    const track = s.el.querySelector(".track");
    track.querySelectorAll(".clone").forEach((c) => c.remove());   // start clean on resize

    // no drifting for reduced motion, or for a short "still" strip that sits as a cut piece of film
    if (reduceMotion.matches || s.el.classList.contains("still")) { s.shift = 0; return; }

    const set = [...track.children];
    s.shift = set.length * pitch;
    const sets = Math.ceil(window.innerWidth / s.shift) + 2;

    for (let n = 1; n < sets; n++) {
      set.forEach((frame) => {
        const copy = frame.cloneNode(true);
        copy.classList.add("clone");
        copy.setAttribute("aria-hidden", "true");
        copy.querySelector(".frame-btn").tabIndex = -1;
        track.appendChild(copy);
      });
    }

    s.pos = s.shift;                 // start in the middle, with film on both sides
    s.el.scrollLeft = s.pos;
    s.written = s.el.scrollLeft;
  });
}

// keep the position inside one set-width window; returns how far it jumped
function wrap(s) {
  let jump = 0;
  while (s.pos >= 2 * s.shift) { s.pos -= s.shift; jump -= s.shift; }
  while (s.pos < s.shift)      { s.pos += s.shift; jump += s.shift; }
  return jump;
}

let last = performance.now();
function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  if (!box.open) {
    strips.forEach((s) => {
      if (!s.shift) return;

      // did the user move it since we last wrote the position?
      const current = s.el.scrollLeft;
      if (Math.abs(current - s.written) > 1.5) {
        s.pos = current;
        s.idleUntil = now + IDLE_MS;
      }

      if (!s.dragging && now >= s.idleUntil) s.pos += s.dir * SPEED * dt;

      const jump = wrap(s);
      if (s.dragging) s.startScroll += jump;

      s.el.scrollLeft = s.pos;
      s.written = s.el.scrollLeft;
    });
  }
  requestAnimationFrame(tick);
}

buildLoops();
requestAnimationFrame(tick);

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(buildLoops, 200);
});
reduceMotion.addEventListener("change", buildLoops);

// Mouse drag. Touch and trackpad already scroll the strip on their own.
strips.forEach((s) => {
  s.el.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    s.dragging = true;
    s.moved = false;
    s.startX = e.clientX;
    s.startScroll = s.el.scrollLeft;
    s.el.classList.add("dragging");
  });

  // a drag that ends on a photo should not also open it
  s.el.addEventListener(
    "click",
    (e) => {
      if (s.moved) {
        s.moved = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );
});

window.addEventListener("pointermove", (e) => {
  strips.forEach((s) => {
    if (!s.dragging) return;
    const dx = e.clientX - s.startX;
    if (Math.abs(dx) > 5) s.moved = true;
    s.el.scrollLeft = s.startScroll - dx;
  });
});

function endDrag() {
  strips.forEach((s) => {
    if (!s.dragging) return;
    s.dragging = false;
    s.idleUntil = performance.now() + IDLE_MS;
    s.el.classList.remove("dragging");
  });
}
window.addEventListener("pointerup", endDrag);
window.addEventListener("pointercancel", endDrag);

// ---------- 2. The viewer ----------
let current = 0;

function stopVideo() {
  if (!boxVideo) return;
  boxVideo.pause();
  boxVideo.removeAttribute("src");   // lets go of the file so nothing keeps downloading
  boxVideo.load();
}

function show(i) {
  current = (i + originals.length) % originals.length;
  const btn = originals[current].querySelector(".frame-btn");
  boxCap.textContent = btn.dataset.caption;

  if (btn.dataset.video && boxVideo) {
    boxImg.hidden = true;
    boxVideo.hidden = false;
    boxVideo.poster = btn.querySelector("img").src;
    boxVideo.src = btn.dataset.video;
    boxVideo.play().catch(() => {});   // if the browser blocks autoplay, the play button is right there
  } else {
    stopVideo();
    if (boxVideo) boxVideo.hidden = true;
    boxImg.hidden = false;
    boxImg.src = btn.dataset.full;
    boxImg.alt = btn.querySelector("img").alt;
  }
}

// with only one item there is nothing to go back or forward to
if (originals.length < 2) box.querySelectorAll(".lb-prev, .lb-next").forEach((b) => (b.hidden = true));

box.addEventListener("close", stopVideo);

// One listener for the whole page covers strip frames, their loop copies and the Photo page.
// (A drag on a strip stops its click earlier on, so it never gets here.)
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".frame-btn");
  if (!btn) return;
  show(Number(btn.dataset.i));
  box.showModal();
});

box.querySelector(".lb-close").addEventListener("click", () => box.close());
box.querySelector(".lb-prev").addEventListener("click", () => show(current - 1));
box.querySelector(".lb-next").addEventListener("click", () => show(current + 1));

// click on the empty area around the photo closes it
box.addEventListener("click", (e) => {
  if (e.target === box) box.close();
});

box.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") show(current - 1);
  if (e.key === "ArrowRight") show(current + 1);
});
