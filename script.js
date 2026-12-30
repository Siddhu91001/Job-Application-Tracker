/* Smart Job Application Tracker
   Flow: load data -> show it on screen -> user changes it -> save -> show again

   1. Data and storage
   2. Small helper functions
   3. Dashboard (cards, chart, upcoming interviews)
   4. Table (search, filter, sort)
   5. Add, edit, delete
   6. Dark mode
   7. Button events and app start
*/

// ========== 1. DATA AND STORAGE ==========
const STORAGE_KEY = "smartJobTracker.apps";
const THEME_KEY = "smartJobTracker.theme";
const STATUSES = ["Applied", "Interview", "Selected", "Rejected"];

// localStorage stores only text, so we use JSON to convert the array
function loadApplications() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return []; // saved data is damaged
  }
}

function saveApplications() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(applications));
}

let applications = loadApplications();

// ========== 2. HELPER FUNCTIONS ==========
const $ = (selector) => document.querySelector(selector);

// Creates an element. textContent is safe: user input is never run as HTML
function createElement(tag, text = "", className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function createButton(text, onClick) {
  const button = createElement("button", text);
  button.onclick = onClick;
  return button;
}

// Today in local time, as YYYY-MM-DD
function getToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// "4.5 LPA" -> 4.5, "30,000" -> 30000, empty -> 0
function getSalaryNumber(salary) {
  const digitsOnly = (salary || "").replace(/,/g, "");
  return parseFloat(digitsOnly.match(/\d+(\.\d+)?/)?.[0]) || 0;
}

// ("2026-12-29", "14:30") -> "29 Dec 2026, 2:30 pm"
function formatDate(date, time) {
  const value = new Date(`${date}T${time || "00:00"}`);
  const options = { day: "numeric", month: "short", year: "numeric" };
  if (time) {
    options.hour = "numeric";
    options.minute = "2-digit";
  }
  return value.toLocaleString("en-IN", options);
}

function countByStatus(status) {
  return applications.filter((app) => app.status === status).length;
}

// Share of applications now in Interview or Selected
function getInterviewRate() {
  if (applications.length === 0) return 0;
  const shortlisted = countByStatus("Interview") + countByStatus("Selected");
  return Math.round((shortlisted / applications.length) * 100);
}

// True if still "Applied" 7 or more days after applying
function needsFollowUp(app) {
  const days = (new Date(getToday()) - new Date(app.appliedDate)) / (1000 * 60 * 60 * 24);
  return app.status === "Applied" && days >= 7;
}

// ========== 3. DASHBOARD ==========
function showCards() {
  const cards = [
    ["Total jobs", applications.length],
    ["Applied", countByStatus("Applied")],
    ["Interviews", countByStatus("Interview")],
    ["Offers", countByStatus("Selected")],
    ["Interview rate", `${getInterviewRate()}%`],
  ];

  $("#cards").replaceChildren(...cards.map(([label, number]) => {
    const card = createElement("div", "", "card");
    card.append(createElement("b", number), createElement("span", label));
    return card;
  }));
}

function showChart() {
  // The biggest count gets a 100% wide bar
  const highest = Math.max(1, ...STATUSES.map(countByStatus));

  $("#bars").replaceChildren(...STATUSES.map((status) => {
    const count = countByStatus(status);

    const fill = createElement("div", "", "fill");
    fill.style.width = `${(count / highest) * 100}%`;
    const track = createElement("div", "", "track");
    track.append(fill);

    const row = createElement("div", "", `bar-row ${status}`);
    row.append(createElement("span", status), track, createElement("b", count));
    return row;
  }));
}

function showUpcomingInterviews() {
  const upcoming = applications
    .filter((app) => app.status === "Interview" && app.interviewDate >= getToday())
    .sort((a, b) =>
      (a.interviewDate + a.interviewTime).localeCompare(b.interviewDate + b.interviewTime));

  if (upcoming.length === 0) {
    $("#upcoming").replaceChildren(createElement("p", "No upcoming interviews.", "empty"));
    return;
  }

  $("#upcoming").replaceChildren(...upcoming.map((app) => {
    const item = createElement("div", "", "up");
    item.append(
      createElement("strong", app.company),
      createElement("div", app.role),
      createElement("small", formatDate(app.interviewDate, app.interviewTime))
    );
    return item;
  }));
}

// ========== 4. TABLE ==========
// Returns the applications that match search + filter, in sorted order
function getVisibleApplications() {
  const searchText = $("#search").value.trim().toLowerCase();
  const selectedStatus = $("#filter").value;

  const sortRules = {
    newest: (a, b) => b.appliedDate.localeCompare(a.appliedDate),
    oldest: (a, b) => a.appliedDate.localeCompare(b.appliedDate),
    company: (a, b) => a.company.localeCompare(b.company),
    salary: (a, b) => getSalaryNumber(b.salary) - getSalaryNumber(a.salary),
  };

  return applications
    .filter((app) =>
      `${app.company} ${app.role} ${app.location}`.toLowerCase().includes(searchText))
    .filter((app) => selectedStatus === "All" || app.status === selectedStatus)
    .sort(sortRules[$("#sort").value]);
}

function createTableRow(app) {
  const companyCell = createElement("td");
  companyCell.append(
    createElement("span", app.company.charAt(0).toUpperCase(), "avatar"),
    createElement("strong", app.company)
  );

  if (app.url) {
    const link = createElement("a", "Job post");
    link.href = app.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    companyCell.append(createElement("br"), link);
  }

  const statusCell = createElement("td");
  // Dropdown to change the status directly from the table
  const select = createElement("select", "", `pill ${app.status}`);
  select.append(...STATUSES.map((status) => createElement("option", status)));
  select.value = app.status;
  select.setAttribute("aria-label", "Change status");
  select.onchange = () => changeStatus(app, select.value);
  statusCell.append(select);
  if (needsFollowUp(app)) {
    statusCell.append(createElement("div", "Follow up", "follow-up"));
  }

  const actionCell = createElement("td");
  actionCell.append(
    createButton("Edit", () => openForm(app)),
    createButton("Delete", () => deleteApplication(app.id))
  );

  const row = createElement("tr");
  row.append(
    companyCell,
    createElement("td", app.role),
    createElement("td", [app.location, app.type].filter(Boolean).join(" · ")),
    createElement("td", app.salary || "–"),
    statusCell,
    actionCell
  );
  return row;
}

function showTable() {
  const visible = getVisibleApplications();

  if (visible.length === 0) {
    const message = applications.length === 0
      ? "No applications yet. Click “Add application” to start."
      : "No applications match your search or filter.";
    const cell = createElement("td", message, "empty");
    cell.colSpan = 6;
    const row = createElement("tr");
    row.append(cell);
    $("#rows").replaceChildren(row);
    return;
  }

  $("#rows").replaceChildren(...visible.map(createTableRow));
}

// Refresh the whole screen
function render() {
  showCards();
  showChart();
  showUpcomingInterviews();
  showTable();
}

// ========== 5. ADD, EDIT, DELETE ==========
const dialog = $("#dialog");
const form = $("#form");

// No argument = add new. With an application = edit it
function openForm(app) {
  form.reset();
  $("#dialogTitle").textContent = app ? "Edit application" : "Add application";
  form.elements.id.value = "";
  form.elements.appliedDate.value = getToday();

  if (app) {
    // Each key (company, role...) matches an input's name
    Object.entries(app).forEach(([key, value]) => {
      form.elements[key].value = value;
    });
  }
  dialog.showModal();
}

function handleSubmit() {
  // FormData reads every input by its name
  const data = Object.fromEntries(new FormData(form));
  ["company", "role", "location", "salary", "url", "notes"].forEach((key) => {
    data[key] = data[key].trim();
  });

  if (data.id) {
    applications = applications.map((app) => (app.id === data.id ? data : app));
  } else {
    data.id = crypto.randomUUID();
    applications.push(data);
  }

  saveApplications();
  render();
}

function deleteApplication(id) {
  if (!confirm("Are you sure you want to delete this application?")) return;
  applications = applications.filter((app) => app.id !== id);
  saveApplications();
  render();
}

function changeStatus(app, status) {
  app.status = status;
  saveApplications();
  render();
}

// Downloads all applications as a file that opens in Excel
function exportToCSV() {
  const keys = ["company", "role", "location", "type", "salary", "appliedDate", "status", "notes"];
  // Quotes keep commas inside a value in one column
  // The leading ' stops Excel treating a value as a formula
  const clean = (value) => {
    const text = String(value || "").replace(/^[=+\-@]/, "'$&");
    return `"${text.replace(/"/g, '""')}"`;
  };
  const lines = applications.map((app) => keys.map((key) => clean(app[key])).join(","));
  const file = new Blob([[keys.join(","), ...lines].join("\n")], { type: "text/csv" });

  const link = createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "job-applications.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

// ========== 6. DARK MODE ==========
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("#themeBtn").textContent = theme === "dark" ? "Light mode" : "Dark mode";
}

function toggleTheme() {
  const newTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, newTheme);
  applyTheme(newTheme);
}

// ========== 7. EVENTS AND START ==========
$("#addBtn").onclick = () => openForm();
$("#cancelBtn").onclick = () => dialog.close();
$("#themeBtn").onclick = toggleTheme;
$("#exportBtn")?.addEventListener("click", exportToCSV);
form.addEventListener("submit", handleSubmit); // method="dialog" closes the popup
$("#search").addEventListener("input", showTable);
$("#filter").addEventListener("change", showTable);
$("#sort").addEventListener("change", showTable);

const systemTheme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
applyTheme(localStorage.getItem(THEME_KEY) || systemTheme);
render();