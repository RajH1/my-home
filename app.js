const LIST_STORAGE_KEY = "home-dashboard-lists";
const CHORE_STORAGE_KEY = "home-dashboard-chores";
const KID_STORAGE_KEY = "home-dashboard-kids";
const THEME_STORAGE_KEY = "home-dashboard-theme";
const HOME_TITLE_STORAGE_KEY = "home-dashboard-title";
const listLabels = {
  todos: { title: "To-dos", empty: "No tasks yet", input: "Add a to-do" },
  shopping: { title: "Shopping list", empty: "No items yet", input: "Add an item" },
};

const storageStatus = document.getElementById("storage-status");

function showStorageError(message) {
  if (!storageStatus) return;
  storageStatus.textContent = message;
  storageStatus.classList.remove("success");
  storageStatus.hidden = false;
}

function clearStorageError() {
  if (!storageStatus) return;
  storageStatus.hidden = true;
  storageStatus.classList.remove("success");
}

function showCopyMessage(message) {
  if (!storageStatus) return;
  storageStatus.textContent = message;
  storageStatus.classList.add("success");
  storageStatus.hidden = false;
}

function copyWithLegacyApi(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  try {
    textarea.select();
    return document.execCommand("copy");
  } finally {
    textarea.remove();
  }
}

async function writeClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (error) {
      if (copyWithLegacyApi(text)) return;
      throw error;
    }
  }
  if (!copyWithLegacyApi(text)) {
    throw new Error("Clipboard access is unavailable.");
  }
}

function bindCopyButtons(lists) {
  document.querySelectorAll(".copy-list-button").forEach((button) => {
    button.addEventListener("click", async () => {
      const listName = button.dataset.list;
      const items = lists[listName];
      if (!items || items.length === 0) {
        showCopyMessage("This list is empty.");
        return;
      }

      try {
        await writeClipboard(items.map((item) => item.text).join("\n"));
        showCopyMessage(`Copied ${items.length} item${items.length === 1 ? "" : "s"}.`);
      } catch (error) {
        showStorageError("Could not copy the list. Check clipboard access and try again.");
      }
    });
  });
}

function loadStoredData(key, isValid, label, fallback) {
  try {
    const savedData = localStorage.getItem(key);
    if (savedData === null) return fallback;
    const data = JSON.parse(savedData);
    if (!isValid(data)) throw new Error("Saved data is invalid.");
    return data;
  } catch (error) {
    showStorageError(`Could not load the saved ${label}.`);
    return fallback;
  }
}

function saveStoredData(key, data, label) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    clearStorageError();
  } catch (error) {
    showStorageError(`Could not save the ${label}. Changes may not survive a reload.`);
  }
}

function isValidListItem(item) {
  return item && typeof item.text === "string" && typeof item.completed === "boolean";
}

function loadLists() {
  return loadStoredData(
    LIST_STORAGE_KEY,
    (data) => data && ["todos", "shopping"].every((key) =>
      Array.isArray(data[key]) && data[key].every(isValidListItem)
    ),
    "lists",
    { todos: [], shopping: [] }
  );
}

function renderList(listName, lists) {
  const listElement = document.getElementById(`${listName}-list`);
  const emptyMessage = document.getElementById(`${listName}-empty`);
  if (!listElement || !emptyMessage) return;

  listElement.replaceChildren();
  emptyMessage.hidden = lists[listName].length > 0;

  lists[listName].forEach((item, index) => {
    const row = document.createElement("li");
    row.className = `list-item${item.completed ? " completed" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = item.completed;
    checkbox.setAttribute("aria-label", `Mark ${item.text} ${item.completed ? "incomplete" : "complete"}`);
    checkbox.addEventListener("change", () => {
      lists[listName][index].completed = checkbox.checked;
      saveStoredData(LIST_STORAGE_KEY, lists, "lists");
      renderList(listName, lists);
    });

    const text = document.createElement("span");
    text.className = "item-text";
    text.textContent = item.text;

    const removeButton = document.createElement("button");
    removeButton.className = "remove-button";
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove ${item.text}`);
    removeButton.addEventListener("click", () => {
      lists[listName].splice(index, 1);
      saveStoredData(LIST_STORAGE_KEY, lists, "lists");
      renderList(listName, lists);
    });

    row.append(checkbox, text, removeButton);
    listElement.append(row);
  });
}

function bindListForm(form, lists) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const listName = form.dataset.list;
    const input = form.querySelector(".list-input");
    const text = input.value.trim();
    if (!text || !Object.prototype.hasOwnProperty.call(lists, listName)) return;

    lists[listName].push({ text, completed: false });
    input.value = "";
    saveStoredData(LIST_STORAGE_KEY, lists, "lists");
    renderList(listName, lists);
    input.focus();
  });
}

function initializeHome() {
  initializeHomeTitle();
  initializeCalendarRefresh();
  initializeDataExport();

  const todayElement = document.getElementById("today");
  if (todayElement) {
    const today = new Date();
    const formatter = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    todayElement.textContent = formatter.format(today);
    todayElement.dateTime = today.toISOString().slice(0, 10);
  }

  const lists = loadLists();
  bindCopyButtons(lists);
  document.querySelectorAll(".list-form").forEach((form) => {
    bindListForm(form, lists);
    renderList(form.dataset.list, lists);
  });
}

function initializeListPage() {
  const params = new URLSearchParams(window.location.search);
  const requestedList = params.get("list");
  const listName = Object.prototype.hasOwnProperty.call(listLabels, requestedList)
    ? requestedList
    : "todos";
  const definition = listLabels[listName];
  const title = document.getElementById("list-title");
  const input = document.getElementById("detail-input");
  const form = document.getElementById("detail-form");
  document.getElementById("todos-detail").hidden = listName !== "todos";
  document.getElementById("shopping-detail").hidden = listName !== "shopping";

  document.title = `${definition.title} — Home`;
  title.textContent = definition.title;
  input.placeholder = definition.input;
  input.setAttribute("aria-label", definition.input);
  form.dataset.list = listName;
  document.querySelector(".copy-list-button").dataset.list = listName;

  const lists = loadLists();
  bindCopyButtons(lists);
  bindListForm(form, lists);
  renderList(listName, lists);
}

function isValidChore(chore) {
  return isValidListItem(chore)
    && typeof chore.assignedTo === "string"
    && (chore.assignedAt === undefined || typeof chore.assignedAt === "string")
    && (chore.dueAt === undefined || typeof chore.dueAt === "string")
    && (chore.id === undefined || typeof chore.id === "string");
}

function formatChoreDate(value) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not scheduled";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function loadKids() {
  return loadStoredData(
    KID_STORAGE_KEY,
    (data) => Array.isArray(data) && data.every((kid) =>
      kid && typeof kid.id === "string" && typeof kid.name === "string"
    ),
    "kid profiles",
    []
  );
}

function saveKids(kids) {
  saveStoredData(KID_STORAGE_KEY, kids, "kid profiles");
}

function getKid(kids, id) {
  return kids.find((kid) => kid.id === id);
}

function renderKids(kids, onChange) {
  const list = document.getElementById("kid-list");
  const select = document.getElementById("chore-assignee");
  if (!list) return;

  list.replaceChildren();

  if (kids.length === 0) {
    const empty = document.createElement("p");
    empty.className = "kid-empty";
    empty.textContent = "No kids added yet";
    list.append(empty);
  }

  kids.forEach((kid) => {
    const chip = document.createElement("div");
    chip.className = "kid-chip";

    const avatar = document.createElement("span");
    avatar.className = "kid-avatar";
    avatar.textContent = kid.name.trim().charAt(0).toUpperCase() || "?";

    const name = document.createElement("span");
    name.className = "kid-name";
    name.textContent = kid.name;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "kid-remove";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${kid.name}`);
    remove.addEventListener("click", () => {
      const nextKids = kids.filter((item) => item.id !== kid.id);
      saveKids(nextKids);
      onChange(nextKids);
    });

    chip.append(avatar, name, remove);
    list.append(chip);
  });

  if (select) {
    const previousValue = select.value;
    select.replaceChildren();
    if (kids.length === 0) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "Add a kid first";
      select.append(option);
      select.disabled = true;
    } else {
      select.disabled = false;
      kids.forEach((kid) => {
        const option = document.createElement("option");
        option.value = kid.id;
        option.textContent = kid.name;
        select.append(option);
      });
      if (getKid(kids, previousValue)) select.value = previousValue;
    }
  }

  const filter = document.getElementById("chore-filter");
  if (filter) {
    const previousFilter = filter.value;
    filter.replaceChildren();
    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.textContent = "All kids";
    filter.append(allOption);
    kids.forEach((kid) => {
      const option = document.createElement("option");
      option.value = kid.id;
      option.textContent = kid.name;
      filter.append(option);
    });
    if (previousFilter !== "all" && getKid(kids, previousFilter)) {
      filter.value = previousFilter;
    }
  }
}

function renderChores(chores, kids) {
  const listElement = document.getElementById("chores-list");
  const emptyMessage = document.getElementById("chores-empty");
  const boardCount = document.getElementById("board-count");
  listElement.replaceChildren();

  const filter = document.getElementById("chore-filter");
  const selectedKid = filter ? filter.value : "all";
  const visibleChores = selectedKid && selectedKid !== "all"
    ? chores.filter((chore) => chore.assignedTo === selectedKid)
    : chores;

  emptyMessage.hidden = visibleChores.length > 0;
  emptyMessage.textContent = selectedKid === "all" || !selectedKid
    ? "No chores yet"
    : "No chores assigned to this kid";

  if (boardCount) {
    boardCount.textContent = `${visibleChores.length} chore${visibleChores.length === 1 ? "" : "s"}`;
  }

  const orderedChores = [...visibleChores].sort((a, b) => {
    const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return aDue - bDue;
  });

  orderedChores.forEach((chore) => {
    const row = document.createElement("li");
    row.className = `list-item chore-item${chore.completed ? " completed" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = chore.completed;
    checkbox.setAttribute("aria-label", `Mark ${chore.text} ${chore.completed ? "incomplete" : "complete"}`);
    checkbox.addEventListener("change", () => {
      chore.completed = checkbox.checked;
      if (checkbox.checked) chore.completedAt = new Date().toISOString();
      else delete chore.completedAt;
      saveStoredData(CHORE_STORAGE_KEY, chores, "chores");
      renderChores(chores, kids);
    });

    const main = document.createElement("div");
    main.className = "chore-main";

    const text = document.createElement("span");
    text.className = "item-text";
    text.textContent = chore.text;

    const dates = document.createElement("div");
    dates.className = "chore-dates";

    const assigned = document.createElement("span");
    assigned.textContent = `Assigned ${formatChoreDate(chore.assignedAt)}`;

    const due = document.createElement("span");
    due.className = "chore-due";
    due.textContent = `Due ${formatChoreDate(chore.dueAt)}`;
    if (!chore.completed && chore.dueAt && new Date(chore.dueAt).getTime() < Date.now()) {
      due.classList.add("overdue");
      due.textContent = `Overdue · ${formatChoreDate(chore.dueAt)}`;
    }

    dates.append(assigned, due);
    main.append(text, dates);

    const assignee = document.createElement("span");
    assignee.className = "assignee";
    const kid = getKid(kids, chore.assignedTo);
    assignee.textContent = kid ? kid.name.charAt(0).toUpperCase() : "?";
    assignee.title = kid ? kid.name : "Unassigned";

    const removeButton = document.createElement("button");
    removeButton.className = "remove-button";
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove ${chore.text}`);
    removeButton.addEventListener("click", () => {
      const originalIndex = chores.indexOf(chore);
      if (originalIndex >= 0) chores.splice(originalIndex, 1);
      saveStoredData(CHORE_STORAGE_KEY, chores, "chores");
      renderChores(chores, kids);
    });

    row.append(checkbox, main, assignee, removeButton);
    listElement.append(row);
  });
}

function initializeChores() {
  let kids = loadKids();
  let chores = loadStoredData(
    CHORE_STORAGE_KEY,
    (data) => Array.isArray(data) && data.every(isValidChore),
    "chores",
    []
  );

  chores = chores.map((chore) => {
    const normalized = { ...chore };
    if (!normalized.id) normalized.id = `chore-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (!normalized.assignedAt) normalized.assignedAt = new Date().toISOString();
    if (!normalized.dueAt) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(18, 0, 0, 0);
      normalized.dueAt = tomorrow.toISOString();
    }
    return normalized;
  });
  saveStoredData(CHORE_STORAGE_KEY, chores, "chores");

  // Preserve chores created by the original J/S version by opening with those names.
  if (kids.length === 0) {
    const legacyIds = [...new Set(chores.map((chore) => chore.assignedTo).filter((id) => id === "J" || id === "S"))];
    if (legacyIds.length > 0) {
      kids = legacyIds.map((id) => ({ id, name: id === "J" ? "Kid 1" : "Kid 2" }));
      saveKids(kids);
    }
  }

  const refreshKids = (nextKids) => {
    kids = nextKids;
    const validIds = new Set(kids.map((kid) => kid.id));
    chores = chores.filter((chore) => validIds.has(chore.assignedTo));
    saveStoredData(CHORE_STORAGE_KEY, chores, "chores");
    renderKids(kids, refreshKids);
    renderChores(chores, kids);
  };

  const kidForm = document.getElementById("kid-form");
  kidForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.getElementById("kid-name");
    const name = input.value.trim();
    if (!name) return;

    const id = `kid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nextKids = [...kids, { id, name }];
    saveKids(nextKids);
    input.value = "";
    refreshKids(nextKids);
  });

  const form = document.getElementById("chore-form");
  const dueInput = document.getElementById("chore-due");
  const defaultDue = new Date();
  defaultDue.setDate(defaultDue.getDate() + 1);
  defaultDue.setHours(18, 0, 0, 0);
  const toLocalDatetimeValue = (date) => {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  };
  dueInput.value = toLocalDatetimeValue(defaultDue);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = form.querySelector(".chore-name-input");
    const assignee = document.getElementById("chore-assignee");
    const text = input.value.trim();
    if (!text || !assignee.value || !dueInput.value) return;

    chores.push({
      id: `chore-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text,
      assignedTo: assignee.value,
      assignedAt: new Date().toISOString(),
      dueAt: new Date(dueInput.value).toISOString(),
      completed: false,
    });
    input.value = "";
    saveStoredData(CHORE_STORAGE_KEY, chores, "chores");
    renderChores(chores, kids);
    input.focus();
  });

  const choreFilter = document.getElementById("chore-filter");
  if (choreFilter) {
    choreFilter.addEventListener("change", () => renderChores(chores, kids));
  }

  renderKids(kids, refreshKids);
  renderChores(chores, kids);
}

function getAutomaticTheme() {
  const hour = new Date().getHours();
  return hour < 7 || hour >= 19 ? "dark" : "light";
}

function getThemePreference() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "auto";
  } catch (error) {
    return "auto";
  }
}

function applyTheme(preference = getThemePreference()) {
  const resolvedTheme = preference === "auto" ? getAutomaticTheme() : preference;
  document.documentElement.dataset.theme = resolvedTheme;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", resolvedTheme === "dark" ? "#111915" : "#f3f5f1");
  }

  document.querySelectorAll(".theme-toggle").forEach((button) => {
    const icon = button.querySelector(".theme-icon");
    const label = button.querySelector(".theme-label");
    if (icon) icon.textContent = resolvedTheme === "dark" ? "☾" : "☀";
    if (label) label.textContent = preference === "auto" ? `Auto · ${resolvedTheme}` : resolvedTheme;
    button.setAttribute("aria-label", `Current theme: ${resolvedTheme}. Switch theme`);
    button.title = preference === "auto"
      ? `Automatic theme: ${resolvedTheme}. Click to choose manually.`
      : `${resolvedTheme} theme. Click to switch.`;
  });
}

function initializeHomeTitle() {
  const titleElement = document.getElementById("home-title");
  const editButton = document.getElementById("edit-title-button");
  const editor = document.getElementById("title-editor");
  const input = document.getElementById("title-input");
  const cancelButton = document.getElementById("cancel-title-edit");
  if (!titleElement || !editButton || !editor || !input) return;

  const applyTitle = (title) => {
    titleElement.textContent = title;
    document.title = `${title} — Home`;
  };

  applyTitle(loadHomeTitle());

  editButton.addEventListener("click", () => {
    input.value = titleElement.textContent;
    titleElement.hidden = true;
    editButton.hidden = true;
    editor.hidden = false;
    input.focus();
    input.select();
  });

  cancelButton.addEventListener("click", () => {
    editor.hidden = true;
    titleElement.hidden = false;
    editButton.hidden = false;
  });

  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    const trimmedTitle = input.value.trim();
    if (!trimmedTitle) return;

    try {
      localStorage.setItem(HOME_TITLE_STORAGE_KEY, trimmedTitle);
    } catch (error) {
      showStorageError("Could not save the home name.");
    }

    applyTitle(trimmedTitle);
    editor.hidden = true;
    titleElement.hidden = false;
    editButton.hidden = false;
  });
}

function initializeCalendarRefresh() {
  const frame = document.getElementById("google-calendar-frame");
  const refreshButton = document.getElementById("calendar-refresh-button");
  if (!frame) return;

  const baseSource = frame.dataset.baseSource || frame.src;
  frame.dataset.baseSource = baseSource;

  const formatCalendarDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}${month}${day}`;
  };

  const getCalendarDate = () => {
    const date = new Date();
    if (date.getHours() >= 19) date.setDate(date.getDate() + 1);
    return date;
  };

  let lastCalendarDate = "";

  const refreshCalendar = () => {
    const calendarDate = getCalendarDate();
    const dateKey = formatCalendarDate(calendarDate);
    lastCalendarDate = dateKey;

    const url = new URL(baseSource, window.location.href);
    url.searchParams.delete("refresh");
    url.searchParams.delete("dates");
    url.searchParams.set("dates", `${dateKey}/${dateKey}`);
    url.searchParams.set("refresh", String(Date.now()));
    frame.src = url.toString();
  };

  refreshCalendar();

  if (refreshButton) refreshButton.addEventListener("click", refreshCalendar);
  setInterval(refreshCalendar, 30 * 60 * 1000);
  setInterval(() => {
    const currentDate = formatCalendarDate(getCalendarDate());
    if (currentDate !== lastCalendarDate) refreshCalendar();
  }, 60 * 1000);
}

function initializeTheme() {
  applyTheme();

  document.querySelectorAll(".theme-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const preference = getThemePreference();
      let next;
      if (preference === "auto") {
        next = getAutomaticTheme() === "dark" ? "light" : "dark";
      } else if (preference === "light") {
        next = "dark";
      } else {
        next = "auto";
      }

      try {
        if (next === "auto") localStorage.removeItem(THEME_STORAGE_KEY);
        else localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch (error) {
        // The theme still applies for this visit if storage is unavailable.
      }
      applyTheme(next);
    });
  });

  setInterval(() => {
    if (getThemePreference() === "auto") applyTheme("auto");
  }, 60 * 1000);
}

function loadHomeTitle() {
  try {
    const stored = localStorage.getItem(HOME_TITLE_STORAGE_KEY);
    return stored && stored.trim() ? stored.trim() : "My Home";
  } catch (error) {
    return "My Home";
  }
}

function initializeDataExport() {
  const button = document.getElementById("export-data-button");
  if (!button) return;

  button.addEventListener("click", () => {
    const read = (key) => {
      try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : null;
      } catch (error) {
        return null;
      }
    };

    const exported = {
      exportedAt: new Date().toISOString(),
      homeTitle: loadHomeTitle(),
      themePreference: getThemePreference(),
      lists: read(LIST_STORAGE_KEY),
      kids: read(KID_STORAGE_KEY),
      chores: read(CHORE_STORAGE_KEY),
    };

    const blob = new Blob([JSON.stringify(exported, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeTitle = exported.homeTitle.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
    link.href = url;
    link.download = `${safeTitle.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showCopyMessage("Export saved.");
  });
}

const page = document.body.dataset.page;
if (page === "home") initializeHome();
if (page === "list") initializeListPage();
if (page === "chores") initializeChores();
initializeTheme();
