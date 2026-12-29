// ---------- Fun facts (fun.html) ----------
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

// ---------- Every page: nav and footer ----------
// Inside the desk monitor, the pointer changes and the "Desk" link zooms back out instead of reloading the desk.
if (window.parent !== window && window.parent.desk) {
  document.documentElement.classList.add("on-desk"); // old-school pointers, see css/style.css
  document.querySelector(".to-desk")?.addEventListener("click", (e) => {
    e.preventDefault();
    window.parent.desk.home();
  });
}

const currentPage = location.pathname.split("/").pop() || "home.html";
document.querySelectorAll(".site-nav a").forEach((a) => {
  if (a.getAttribute("href") === currentPage) a.setAttribute("aria-current", "page");
});

const navToggle = document.querySelector(".nav-toggle");
const siteNav = document.querySelector(".site-nav");
if (navToggle && siteNav) {
  navToggle.addEventListener("click", () => {
    const open = siteNav.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
}

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

// ---------- Links (home.html) ----------
const linkList = document.getElementById("link-list");
if (linkList) {
  (window.LINKS || []).forEach(({ label, url }) => {
    const li = el("li");
    li.append(makeLink(label, url));
    linkList.append(li);
  });
}

// ---------- Projects (home.html and projects.html) ----------
function projectCard(project) {
  const card = el("article", "project-card");
  if (project.image) {
    const img = el("img");
    img.src = project.image;
    img.alt = project.title;
    img.loading = "lazy";
    card.append(img);
  }
  card.append(el("h3", "", project.title), el("p", "", project.description));

  const tags = el("ul", "tag-list");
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

const featured = document.getElementById("featured-projects");
if (featured) featured.append(...projects.filter((p) => p.featured).map(projectCard));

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

// ---------- Random fact card (fun.html) ----------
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
