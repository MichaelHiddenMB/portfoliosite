// ---------- Fun facts ----------
const FACTS = [
  "Fun fact one goes here.",
  "Fun fact two goes here.",
  "Fun fact three goes here.",
];

// Small helper: make an element with a class and text.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function makeLink(label, url) {
  const a = el("a", "", label);
  a.href = url;
  if (url.startsWith("http")) {
    a.target = "_blank";
    a.rel = "noopener";
  }
  return a;
}

// ---------- Top bar ----------
// Inside the desk monitor, the "Desk" link zooms back out instead of reloading the desk.
if (window.parent !== window && window.parent.desk) {
  document.querySelector(".to-desk").addEventListener("click", (e) => {
    e.preventDefault();
    window.parent.desk.home();
  });
}

const bar = document.querySelector(".bar");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const sectionLinks = [...bar.querySelectorAll('a[href^="#"]')];
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  const section = document.querySelector(a.hash);
  a.addEventListener("click", (e) => {
    e.preventDefault();
    const top = section.id === "home" ? 0 : section.getBoundingClientRect().top + scrollY - bar.offsetHeight;
    scrollTo({ top, behavior: calm.matches ? "auto" : "smooth" });
    section.focus({ preventScroll: true }); // so Tab carries on from there
    history.replaceState(null, "", a.hash); // the Back button still leaves the site in one press
  });
});

// Mark the section crossing the middle of the window.
const watcher = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    for (const a of sectionLinks) {
      if (a.hash === `#${target.id}`) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
  }
}, { rootMargin: "-49% 0px -50% 0px" });
document.querySelectorAll(".sheet").forEach((s) => watcher.observe(s));

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

// ---------- Links: the hotbar ----------
const hotbar = document.getElementById("hotbar");
const hotbarButtons = document.querySelectorAll('[aria-controls="hotbar"]');
let openedBy = null; // where the keyboard goes back to when it closes

document.getElementById("hotbar-slots").append(...(window.LINKS || []).map(({ label, url, icon }) => {
  const li = el("li"), a = el("a", "slot"), img = el("img");
  a.href = url;
  if (!url.startsWith("mailto:")) {
    a.target = "_blank";
    a.rel = "noopener";
  }
  img.src = `assets/images/hotbar/${icon}`;
  img.alt = "";
  a.append(img, el("span", "tip", label));
  li.append(a);
  return li;
}));

function showHotbar(open, button) {
  hotbar.hidden = !open;
  hotbarButtons.forEach((b) => b.setAttribute("aria-expanded", String(open)));
  if (open) {
    openedBy = button;
    hotbar.querySelector(".slot").focus({ preventScroll: true });
  } else openedBy?.focus({ preventScroll: true });
}
hotbarButtons.forEach((b) => b.addEventListener("click", () => showHotbar(hotbar.hidden, b)));
document.getElementById("hotbar-close").addEventListener("click", () => showHotbar(false));
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || hotbar.hidden) return;
  e.stopPropagation(); // on the desk monitor, Escape would also leave the computer
  showHotbar(false);
});

// ---------- Projects ----------
function projectCard(project) {
  const card = el("article", "scrap project");
  if (project.image) {
    const img = el("img");
    img.src = project.image;
    img.alt = project.title;
    img.loading = "lazy";
    card.append(img);
  } else {
    const art = el("div", `art art-${projects.indexOf(project) % 3}`, project.title.split(" ").pop()[0]);
    art.setAttribute("aria-hidden", "true");
    card.append(art);
  }
  if (project.featured) card.append(el("span", "star", "Featured"));
  card.append(el("h3", "", project.title), el("p", "", project.description));

  const tags = el("ul", "tags");
  (project.tags || []).forEach((tag) => tags.append(el("li", "", tag)));
  card.append(tags);

  if (project.url || project.repo) {
    const links = el("div", "project-links");
    if (project.url) links.append(makeLink("Visit", project.url));
    if (project.repo) links.append(makeLink("Code", project.repo));
    card.append(links);
  }
  return card;
}

const projects = window.PROJECTS || [];

const allProjects = document.getElementById("all-projects");
const filters = document.getElementById("project-filters");
if (allProjects && filters) {
  const show = (tag) => {
    const visible = tag === "all" ? projects : projects.filter((p) => (p.tags || []).includes(tag));
    allProjects.replaceChildren(...visible.map(projectCard));
    filters.querySelectorAll("button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.tag === tag));
    });
  };

  const tags = ["all", ...new Set(projects.flatMap((p) => p.tags || []))];
  tags.forEach((tag) => {
    const button = el("button", "", tag);
    button.type = "button";
    button.dataset.tag = tag;
    button.addEventListener("click", () => show(tag));
    filters.append(button);
  });
  show("all");
}

// ---------- Random fact card ----------
const factCard = document.getElementById("fact-card");
if (factCard) {
  const factText = document.getElementById("fact-text");
  let last = -1;
  factCard.addEventListener("click", () => {
    let next = Math.floor(Math.random() * FACTS.length);
    if (next === last) next = (next + 1) % FACTS.length;
    last = next;
    factText.textContent = FACTS[next];
  });
}
