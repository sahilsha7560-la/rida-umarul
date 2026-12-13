/**
 * WISHES WALL — guests leave duas & wishes, shown live on the site.
 * Stored in Firebase Firestore (collection "wishes").
 * Firebase settings live in wedding-config.js -> firebase: { ... }
 */
const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
const MAX_NAME = 60, MAX_MSG = 400, PAGE = 24;

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ago = (d) => {
  if (!d) return "just now";
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

function mountWishesWall(root) {
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = "1";
  const C = window.WEDDING_CONFIG || {};
  const title = C.wishesTitle || "Wishes & Duas";
  const sub = C.wishesSubtitle || "Leave a few words of love for Rida & Farook. Your wishes will appear here for everyone to see.";

  root.innerHTML = `
    <div class="ww-inner">
      <p class="ww-kicker">With love</p>
      <h2 class="ww-title font-display">${esc(title)}</h2>
      <p class="ww-sub">${esc(sub)}</p>

      <form class="ww-form" novalidate>
        <input class="ww-input" name="name" maxlength="${MAX_NAME}" placeholder="Your name" autocomplete="name" required />
        <textarea class="ww-input ww-text" name="message" maxlength="${MAX_MSG}" rows="4" placeholder="Write your wish or dua…" required></textarea>
        <div class="ww-row">
          <span class="ww-count">0 / ${MAX_MSG}</span>
          <button class="ww-btn" type="submit"><span>Send wishes</span></button>
        </div>
        <p class="ww-status" role="status"></p>
      </form>

      <div class="ww-wall" aria-live="polite"></div>
      <p class="ww-empty">Be the first to leave a wish ♡</p>
      <button class="ww-more" type="button" hidden>Show more wishes</button>
    </div>`;

  const form = root.querySelector(".ww-form");
  const wall = root.querySelector(".ww-wall");
  const empty = root.querySelector(".ww-empty");
  const more = root.querySelector(".ww-more");
  const status = root.querySelector(".ww-status");
  const count = root.querySelector(".ww-count");
  const btn = root.querySelector(".ww-btn");
  form.message.addEventListener("input", () => (count.textContent = `${form.message.value.length} / ${MAX_MSG}`));

  const cfg = C.firebase || {};
  if (!cfg.apiKey || !cfg.projectId) {
    status.textContent = "The wishes wall is not connected yet.";
    btn.disabled = true;
    return;
  }

  let shown = PAGE, all = [];
  const seen = new Set();
  const render = () => {
    const list = all.slice(0, shown);
    wall.innerHTML = list.map((w, i) => `
      <figure class="ww-card${seen.has(w.id) ? "" : " ww-new"}" style="--d:${seen.has(w.id) ? 0 : Math.min(i, 8) * 70}ms">
        <span class="ww-quote" aria-hidden="true">“</span>
        <blockquote>${esc(w.message)}</blockquote>
        <figcaption><span class="ww-name">${esc(w.name)}</span><span class="ww-time">${ago(w.at)}</span></figcaption>
      </figure>`).join("");
    list.forEach((w) => seen.add(w.id));
    empty.hidden = all.length > 0;
    more.hidden = all.length <= shown;
  };
  more.addEventListener("click", () => { shown += PAGE; render(); });

  // Until Firebase is ready, stop the form from reloading the page
  form.addEventListener("submit", (e) => e.preventDefault());
  const connect = () => Promise.all([import(FB + "firebase-app.js"), import(FB + "firebase-firestore.js")]).then(([app, fs]) => {
    const db = fs.getFirestore(app.initializeApp(cfg));
    const col = fs.collection(db, "wishes");
    fs.onSnapshot(fs.query(col, fs.orderBy("createdAt", "desc"), fs.limit(300)), (snap) => {
      all = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((w) => w.hidden !== true)
        .map((w) => ({ ...w, at: w.createdAt && w.createdAt.toDate ? w.createdAt.toDate() : null }));
      render();
    }, () => { status.textContent = "Could not load wishes right now."; });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = form.name.value.trim().slice(0, MAX_NAME);
      const message = form.message.value.trim().slice(0, MAX_MSG);
      if (!name || !message) { status.textContent = "Please add your name and a wish."; return; }
      const last = +localStorage.getItem("ww_last") || 0;
      if (Date.now() - last < 30000) { status.textContent = "Thank you! Please wait a moment before sending another."; return; }
      btn.disabled = true; status.textContent = "Sending…";
      try {
        await fs.addDoc(col, { name, message, createdAt: fs.serverTimestamp() });
        localStorage.setItem("ww_last", String(Date.now()));
        form.message.value = ""; count.textContent = `0 / ${MAX_MSG}`;
        status.textContent = "Jazakallah khair — your wish has been added ♡";
      } catch (err) {
        status.textContent = "Sorry, that didn't go through. Please try again.";
      } finally { btn.disabled = false; }
    });
  }).catch(() => { status.textContent = "Could not connect to the wishes wall."; });

  // Load Firebase only when the guest is near the wall, to keep the first load light
  if (!("IntersectionObserver" in window)) return connect();
  const io = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) { io.disconnect(); connect(); }
  }, { rootMargin: "900px 0px" });
  io.observe(root);
}

window.mountWishesWall = mountWishesWall;
window.dispatchEvent(new Event("wishes-ready"));
