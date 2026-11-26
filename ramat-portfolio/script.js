const API_URL = "https://script.google.com/macros/s/AKfycbzQi3UWeGm0C56iel0FwHlU3KL2H5xUdoRDIoups2C2hIeK89YpYhKzaUSd5dYWmz5j/exec";

/* =========================================================
   GENERAL HELPERS
========================================================= */

const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function safeURL(value = "") {
  const url = String(value).trim();
  if (!url) return "";

  try {
    const parsed = new URL(url);
    return ["http:", "https:"].includes(parsed.protocol) ? url : "";
  } catch {
    return "";
  }
}

function validImageURL(value = "") {
  return safeURL(value);
}

async function getData(action) {
  const response = await fetch(
    `${API_URL}?action=${encodeURIComponent(action)}`
  );

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  const result = await response.json();

  if (!result.success) {
    throw new Error(result.error || "Unable to retrieve data.");
  }

  return Array.isArray(result.data) ? result.data : [];
}

function animateCounter(element, target) {
  if (!element) return;
  const end = Number(target);
  if (isNaN(end)) {
    element.textContent = target;
    return;
  }
  const duration = 600;
  const startTime = performance.now();

  function update(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = Math.round(eased * end);
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

/* =========================================================
   NAVIGATION & INTERACTIONS
========================================================= */

function setupMenu() {
  const button = $("#menuButton");
  const nav = $("#navMenu");

  if (!button || !nav) return;

  const menuIcon = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>`;
  const closeIcon = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

  button.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("open");
    button.setAttribute("aria-expanded", String(isOpen));
    button.innerHTML = isOpen ? closeIcon : menuIcon;
  });

  nav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      nav.classList.remove("open");
      button.setAttribute("aria-expanded", "false");
      button.innerHTML = menuIcon;
    });
  });

  document.addEventListener("click", event => {
    if (nav.classList.contains("open") && !nav.contains(event.target) && !button.contains(event.target)) {
      nav.classList.remove("open");
      button.setAttribute("aria-expanded", "false");
      button.innerHTML = menuIcon;
    }
  });
}

function setActiveNav() {
  const page = (
    location.pathname.split("/").pop() || "index.html"
  ).toLowerCase();

  $$("#navMenu a").forEach(link => {
    const href = (link.getAttribute("href") || "").toLowerCase();
    if (href.split("/").pop() === page) {
      link.classList.add("active");
    }
  });
}

function setupContactCopy() {
  const copyBtn = $("#copyEmailBtn");
  const emailText = $("#emailText");

  if (!copyBtn || !emailText) return;

  copyBtn.addEventListener("click", async () => {
    const email = emailText.textContent.trim();
    try {
      await navigator.clipboard.writeText(email);
      const original = copyBtn.textContent;
      copyBtn.textContent = "Copied!";
      copyBtn.classList.add("primary");
      copyBtn.classList.remove("secondary");
      setTimeout(() => {
        copyBtn.textContent = original;
        copyBtn.classList.remove("primary");
        copyBtn.classList.add("secondary");
      }, 2000);
    } catch {
      copyBtn.textContent = "Copy failed";
    }
  });
}

/* =========================================================
   PROJECT IMAGE HANDLING
========================================================= */

function getProjectImages(project) {
  const possibleImages = [
    project["Image 1"],
    project["Image 2"],
    project["Image 3"],
    project.Images,
    project["Project Images"]
  ];

  const images = [];

  possibleImages.forEach(value => {
    if (!value) return;

    String(value)
      .split(/[\n,]+/)
      .map(item => item.trim())
      .filter(Boolean)
      .forEach(item => {
        const url = validImageURL(item);
        if (url && !images.includes(url)) {
          images.push(url);
        }
      });
  });

  return images;
}

function renderProjectImage(url, title, className = "") {
  if (!url) {
    return `<div class="project-image-placeholder">System Preview</div>`;
  }

  return `
    <img
      class="${className}"
      src="${escapeHTML(url)}"
      alt="${escapeHTML(title)}"
      loading="lazy"
      onerror="this.parentElement.innerHTML='<div class=\'project-image-placeholder\'>System Preview</div>';"
    >
  `;
}

/* =========================================================
   PROJECTS (WITH CATEGORY FILTER + LIVE SEARCH)
========================================================= */

let allProjects = [];
let activeProjectCategory = "all";
let projectSearchQuery = "";

async function loadProjects() {
  const grid = $("#projectsGrid");
  const count = $("#projectCount");

  if (!grid && !count) return;

  try {
    const projects = await getData("projects");

    allProjects = projects.filter(project => {
      const status = String(project.Status || "Published")
        .trim()
        .toLowerCase();
      return status === "published";
    });

    if (count) {
      animateCounter(count, allProjects.length);
    }

    if (!grid) return;

    renderFilters(allProjects);
    setupProjectSearch();
    renderProjects();

  } catch (error) {
    console.error("Projects error:", error);
    if (count) count.textContent = "—";
    if (grid) {
      grid.innerHTML = `
        <p class="loading">
          Unable to load projects right now. Please try again later.
        </p>
      `;
    }
  }
}

function setupProjectSearch() {
  const searchInput = $("#projectSearch");
  if (!searchInput) return;

  searchInput.addEventListener("input", event => {
    projectSearchQuery = event.target.value.trim().toLowerCase();
    renderProjects();
  });
}

function renderFilters(projects) {
  const container = $("#categoryFilters");
  if (!container) return;

  const categories = [
    ...new Set(
      projects
        .map(project => String(project.Category || "").trim())
        .filter(Boolean)
    )
  ];

  container.innerHTML = `
    <button class="filter active" type="button" data-category="all">All (${projects.length})</button>
    ${categories.map(category => {
      const catCount = projects.filter(p => String(p.Category || "").trim() === category).length;
      return `
        <button
          class="filter"
          type="button"
          data-category="${escapeHTML(category)}"
        >${escapeHTML(category)} (${catCount})</button>
      `;
    }).join("")}
  `;

  container.querySelectorAll(".filter").forEach(button => {
    button.addEventListener("click", () => {
      container.querySelectorAll(".filter").forEach(item => {
        item.classList.remove("active");
      });
      button.classList.add("active");
      activeProjectCategory = button.dataset.category;
      renderProjects();
    });
  });
}

function renderProjects() {
  const grid = $("#projectsGrid");
  if (!grid) return;

  const filtered = allProjects.filter(project => {
    const matchesCategory =
      activeProjectCategory === "all" ||
      String(project.Category || "").trim() === activeProjectCategory;

    if (!matchesCategory) return false;
    if (!projectSearchQuery) return true;

    const haystack = [
      project.Title,
      project.Category,
      project["Short Description"],
      project.Tools,
      project.Problem,
      project.Solution
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(projectSearchQuery);
  });

  if (!filtered.length) {
    grid.innerHTML = `
      <p class="loading">No matching projects found. Try clearing your filter or search term.</p>
    `;
    return;
  }

  grid.innerHTML = filtered.map(project => {
    const images = getProjectImages(project);
    const firstImage = images[0] || "";
    const title = project.Title || "Untitled Project";
    const toolsList = String(project.Tools || "")
      .split(",")
      .map(t => t.trim())
      .filter(Boolean)
      .slice(0, 3);

    return `
      <article class="project-card">
        <div class="project-image">
          ${firstImage
            ? renderProjectImage(firstImage, title)
            : `<div class="project-image-placeholder">System Preview</div>`
          }
          ${images.length > 1
            ? `<span class="image-count">${images.length} images</span>`
            : ""
          }
        </div>

        <div class="project-body">
          <div class="project-meta-top">
            <span class="project-category">
              ${escapeHTML(project.Category || "Project")}
            </span>
            ${project.Date ? `<span class="project-year">${escapeHTML(project.Date)}</span>` : ""}
          </div>

          <h3>${escapeHTML(title)}</h3>

          <p>
            ${escapeHTML(project["Short Description"] || "")}
          </p>

          ${toolsList.length ? `
            <div class="project-tools-preview">
              ${toolsList.map(tool => `<span class="tool-chip">${escapeHTML(tool)}</span>`).join("")}
            </div>
          ` : ""}

          <button
            class="button secondary project-link"
            type="button"
            data-project-index="${allProjects.indexOf(project)}"
          >
            View Case Study <span aria-hidden="true">↗</span>
          </button>
        </div>
      </article>
    `;
  }).join("");

  observeRevealElements(grid);

  grid.querySelectorAll(".project-link").forEach(button => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.projectIndex);
      openProject(allProjects[index], button);
    });
  });
}

/* =========================================================
   PROJECT DETAILS MODAL (WITH FOCUS MANAGEMENT)
========================================================= */

let lastFocusedTrigger = null;

function openProject(project, triggerEl = null) {
  const modal = $("#projectModal");
  const body = $("#modalBody");

  if (!modal || !body || !project) return;

  lastFocusedTrigger = triggerEl || document.activeElement;

  const images = getProjectImages(project);

  const githubURL = safeURL(
    project["GitHub URL"] ||
    project["Github URL"] ||
    project["GitHub Link"] ||
    project["Repository URL"] ||
    project.GitHub
  );

  const liveURL = safeURL(
    project["Live URL"] ||
    project["Demo URL"] ||
    project["Live Demo"] ||
    project["Project URL"] ||
    project["Live Link"] ||
    project.Demo
  );

  const imageGallery = images.length
    ? `
      <div class="project-gallery">
        ${images.map((url, index) => `
          <figure class="gallery-image">
            <img
              src="${escapeHTML(url)}"
              alt="${escapeHTML(project.Title || "Project")} - Image ${index + 1}"
              loading="lazy"
              onerror="this.parentElement.style.display='none';"
            >
          </figure>
        `).join("")}
      </div>
    `
    : "";

  const links = (githubURL || liveURL)
    ? `
      <div class="project-external-links">
        ${liveURL ? `
          <a
            class="button primary"
            href="${escapeHTML(liveURL)}"
            target="_blank"
            rel="noopener noreferrer"
          >
            View Live Project ↗
          </a>
        ` : ""}

        ${githubURL ? `
          <a
            class="button secondary"
            href="${escapeHTML(githubURL)}"
            target="_blank"
            rel="noopener noreferrer"
          >
            View GitHub Repository ↗
          </a>
        ` : ""}
      </div>
    `
    : "";

  body.innerHTML = `
    <div class="project-detail">
      <p class="eyebrow">
        ${escapeHTML(project.Category || "PROJECT")}
        ${project.Date ? ` • ${escapeHTML(project.Date)}` : ""}
      </p>

      <h2 id="modalProjectTitle">${escapeHTML(project.Title || "Untitled Project")}</h2>

      <p class="project-detail-intro">
        ${escapeHTML(project["Short Description"] || "")}
      </p>

      ${imageGallery}

      <div class="project-detail-grid">
        ${project.Problem ? `
          <section class="project-detail-box">
            <h3>The Challenge</h3>
            <p>${escapeHTML(project.Problem)}</p>
          </section>
        ` : ""}

        ${project.Solution ? `
          <section class="project-detail-box">
            <h3>Approach &amp; Solution</h3>
            <p>${escapeHTML(project.Solution)}</p>
          </section>
        ` : ""}

        ${project.Impact ? `
          <section class="project-detail-box">
            <h3>Results &amp; Impact</h3>
            <p>${escapeHTML(project.Impact)}</p>
          </section>
        ` : ""}

        ${project.Tools ? `
          <section class="project-detail-box">
            <h3>Tools &amp; Technologies</h3>
            <p>${escapeHTML(project.Tools)}</p>
          </section>
        ` : ""}
      </div>

      ${links}
    </div>
  `;

  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  $("#closeModal")?.focus();
}

function closeProjectModal() {
  const modal = $("#projectModal");
  if (!modal || !modal.classList.contains("show")) return;

  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");

  if (lastFocusedTrigger && typeof lastFocusedTrigger.focus === "function") {
    lastFocusedTrigger.focus();
  }
}

function setupModal() {
  const modal = $("#projectModal");
  if (!modal) return;

  const closeButton = $("#closeModal");
  const overlay = $(".modal-overlay", modal);

  closeButton?.addEventListener("click", closeProjectModal);
  overlay?.addEventListener("click", closeProjectModal);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeProjectModal();
    }
  });
}

/* =========================================================
   SKILLS (WITH CATEGORY FILTERING)
========================================================= */

let allSkills = [];

async function loadSkills() {
  const grid = $("#skillsGrid");
  const count = $("#skillCount");

  if (!grid && !count) return;

  try {
    allSkills = await getData("skills");

    if (count) animateCounter(count, allSkills.length);
    if (!grid) return;

    renderSkillFilters(allSkills);
    renderSkillsList("all");

  } catch (error) {
    console.error("Skills error:", error);
    if (count) count.textContent = "—";
    if (grid) {
      grid.innerHTML = `<p class="loading">Unable to load skills right now.</p>`;
    }
  }
}

function renderSkillFilters(skills) {
  const container = $("#skillFilters");
  if (!container) return;

  const categories = [
    ...new Set(
      skills
        .map(s => String(s.Category || "").trim())
        .filter(Boolean)
    )
  ];

  if (categories.length <= 1) return;

  container.innerHTML = `
    <button class="filter active" type="button" data-category="all">All Skills (${skills.length})</button>
    ${categories.map(cat => `
      <button class="filter" type="button" data-category="${escapeHTML(cat)}">${escapeHTML(cat)}</button>
    `).join("")}
  `;

  container.querySelectorAll(".filter").forEach(btn => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".filter").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderSkillsList(btn.dataset.category);
    });
  });
}

function renderSkillsList(category = "all") {
  const grid = $("#skillsGrid");
  if (!grid) return;

  const filtered = category === "all"
    ? allSkills
    : allSkills.filter(s => String(s.Category || "").trim() === category);

  grid.innerHTML = filtered.map(skill => `
    <article class="skill-card">
      ${skill.Category ? `<span class="skill-badge">${escapeHTML(skill.Category)}</span>` : ""}
      <h3>${escapeHTML(skill.Skill || "")}</h3>
      <p>${escapeHTML(skill.Description || "")}</p>
    </article>
  `).join("") || `<p class="loading">No skills added yet.</p>`;
  observeRevealElements(grid);
}

/* =========================================================
   EXPERIENCE
========================================================= */

async function loadExperience() {
  const list = $("#experienceList");
  if (!list) return;

  try {
    const items = await getData("experience");

    list.innerHTML = items.map(item => {
      const isCurrent = String(item.Current || "").trim().toLowerCase() === "yes" ||
        String(item["End Date"] || "").trim().toLowerCase() === "present";

      return `
        <article class="experience-card">
          <div class="experience-header">
            <div class="experience-meta">
              <span>${escapeHTML(item["Start Date"] || "")} – ${escapeHTML(item["End Date"] || "Present")}</span>
              ${isCurrent ? `<span class="current-pill">Current</span>` : ""}
            </div>
          </div>

          <h3>${escapeHTML(item.Role || "")}</h3>
          <strong>${escapeHTML(item.Organization || "")}</strong>
          <p>${escapeHTML(item.Description || "")}</p>
        </article>
      `;
    }).join("") || `<p class="loading">No experience added yet.</p>`;
    observeRevealElements(list);

  } catch (error) {
    console.error("Experience error:", error);
    list.innerHTML = `<p class="loading">Unable to load experience right now.</p>`;
  }
}

/* =========================================================
   CERTIFICATIONS
========================================================= */

async function loadCertifications() {
  const grid = $("#certificationsGrid");
  if (!grid) return;

  try {
    const items = await getData("certifications");

    const published = items.filter(item =>
      String(item.Status || "Published").trim().toLowerCase() === "published"
    );

    if (!published.length) {
      grid.innerHTML = `
        <p class="loading">
          Certifications and professional development will be listed here soon.
        </p>
      `;
      return;
    }

    grid.innerHTML = published.map(item => {
      const certificateURL = safeURL(item["Certificate URL"]);

      return `
        <article class="certification-card">
          <div class="certification-meta">
            ${escapeHTML(item.Issuer || "Professional Development")}
            ${item.Date ? ` · ${escapeHTML(item.Date)}` : ""}
          </div>

          <h3>${escapeHTML(item.Name || "Certification")}</h3>

          ${item.Description ? `<p>${escapeHTML(item.Description)}</p>` : ""}

          ${certificateURL ? `
            <a
              class="button secondary small-btn"
              href="${escapeHTML(certificateURL)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              View Credential ↗
            </a>
          ` : ""}
        </article>
      `;
    }).join("");
    observeRevealElements(grid);

  } catch (error) {
    console.error("Certifications error:", error);
    grid.innerHTML = `<p class="loading">Unable to load certifications right now.</p>`;
  }
}

/* =========================================================
   CV
========================================================= */

async function loadHomeCV() {
  const viewButton = $("#viewCVButton");
  const downloadButton = $("#downloadCVButton");
  const status = $("#cvStatus");

  if (!viewButton || !downloadButton || !status) return;

  try {
    const response = await fetch(`${API_URL}?action=cv`);

    if (!response.ok) {
      throw new Error("CV request failed.");
    }

    const cv = await response.json();

    if (!cv.success || !cv.available) {
      status.textContent = "My latest CV will be available here soon.";
      return;
    }

    const viewURL = safeURL(cv.viewUrl);
    const downloadURL = safeURL(cv.downloadUrl);

    if (viewURL) {
      viewButton.href = viewURL;
      viewButton.hidden = false;
    }

    if (downloadURL) {
      downloadButton.href = downloadURL;
      downloadButton.hidden = false;
    }

    status.textContent = cv.fileName
      ? `Latest CV: ${cv.fileName}`
      : "My latest CV is available.";

  } catch (error) {
    console.error("CV error:", error);
    status.textContent = "My CV is temporarily unavailable. Please check back soon.";
  }
}

/* =========================================================
   INITIALISE (PAGE-SCOPED CALLS)
========================================================= */

function initPortfolio() {
  setupAmbientMotion();
  setupHeroRotatingText();
  setupHeroProfileTilt();
  setupMenu();
  setActiveNav();
  setupModal();
  setupContactCopy();
  observeRevealElements();

  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  if ($("#projectsGrid") || $("#projectCount")) loadProjects();
  if ($("#skillsGrid") || $("#skillCount")) loadSkills();
  if ($("#experienceList")) loadExperience();
  if ($("#certificationsGrid")) loadCertifications();
  if ($("#viewCVButton")) loadHomeCV();
}

document.addEventListener("DOMContentLoaded", initPortfolio);


/* =========================================================
   LIVE ANIMATIONS & INTERACTIVE MOTION ENGINE
========================================================= */

let scrollObserver = null;

function setupAmbientMotion() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // 1. Top reading/scroll progress bar
  if (!$(".scroll-progress-bar")) {
    const progressBar = document.createElement("div");
    progressBar.className = "scroll-progress-bar";
    progressBar.setAttribute("aria-hidden", "true");
    document.body.prepend(progressBar);

    const updateScrollUI = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      progressBar.style.width = `${pct}%`;

      const navbar = $(".navbar");
      if (navbar) {
        navbar.classList.toggle("scrolled", scrollTop > 18);
      }
    };

    window.addEventListener("scroll", updateScrollUI, { passive: true });
    updateScrollUI();
  }

  // 2. Soft floating ambient background orbs
  if (!$(".ambient-bg")) {
    const ambient = document.createElement("div");
    ambient.className = "ambient-bg";
    ambient.setAttribute("aria-hidden", "true");
    ambient.innerHTML = `
      <span class="ambient-orb orb-1"></span>
      <span class="ambient-orb orb-2"></span>
    `;
    document.body.prepend(ambient);
  }
}

function setupHeroRotatingText() {
  const heroSpan = $(".hero h1 span");
  if (!heroSpan || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const phrases = [
    "useful systems.",
    "clearer workflows.",
    "actionable dashboards.",
    "automated operations."
  ];

  heroSpan.classList.add("dynamic-word-wrap");
  heroSpan.innerHTML = `<span class="dynamic-word">${escapeHTML(phrases[0])}</span>`;

  const wordEl = $(".dynamic-word", heroSpan);
  let index = 0;

  setInterval(() => {
    if (document.hidden) return;
    wordEl.classList.add("is-changing");

    setTimeout(() => {
      index = (index + 1) % phrases.length;
      wordEl.textContent = phrases[index];
      wordEl.classList.remove("is-changing");
    }, 340);
  }, 3200);
}

function setupHeroProfileTilt() {
  const profile = $(".hero-profile");
  if (!profile || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  profile.addEventListener("mousemove", event => {
    const rect = profile.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    profile.style.transform = `perspective(900px) rotateY(${(x * 6).toFixed(2)}deg) rotateX(${(-y * 6).toFixed(2)}deg)`;
  });

  profile.addEventListener("mouseleave", () => {
    profile.style.transform = "";
  });
}

function observeRevealElements(container = document) {
  const targets = $$(
    ".section-heading, .about-grid > div, .highlight, .pillar-item, .project-card, .skill-card, .experience-card, .certification-card, .cv-card, .contact-card",
    container
  );

  if (!targets.length) return;

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    targets.forEach(el => el.classList.add("is-visible"));
    return;
  }

  if (!scrollObserver) {
    scrollObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            scrollObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );
  }

  targets.forEach((el, idx) => {
    if (!el.classList.contains("reveal-on-scroll")) {
      el.classList.add("reveal-on-scroll");
      el.style.setProperty("--reveal-delay", `${(idx % 6) * 65}ms`);
    }
    if (!el.classList.contains("is-visible")) {
      scrollObserver.observe(el);
    }
  });
}
