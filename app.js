const LIST_STORAGE_KEY = "home-dashboard-lists";
const CHORE_STORAGE_KEY = "home-dashboard-chores";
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
  return isValidListItem(chore) && ["J", "S"].includes(chore.assignedTo);
}

function renderChores(chores) {
  const listElement = document.getElementById("chores-list");
  const emptyMessage = document.getElementById("chores-empty");
  listElement.replaceChildren();
  emptyMessage.hidden = chores.length > 0;

  chores.forEach((chore, index) => {
    const row = document.createElement("li");
    row.className = `list-item chore-item${chore.completed ? " completed" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = chore.completed;
    checkbox.setAttribute("aria-label", `Mark ${chore.text} ${chore.completed ? "incomplete" : "complete"}`);
    checkbox.addEventListener("change", () => {
      chores[index].completed = checkbox.checked;
      saveStoredData(CHORE_STORAGE_KEY, chores, "chores");
      renderChores(chores);
    });

    const text = document.createElement("span");
    text.className = "item-text";
    text.textContent = chore.text;

    const assignee = document.createElement("span");
    assignee.className = `assignee assignee-${chore.assignedTo.toLowerCase()}`;
    assignee.textContent = chore.assignedTo;

    const removeButton = document.createElement("button");
    removeButton.className = "remove-button";
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove ${chore.text}`);
    removeButton.addEventListener("click", () => {
      chores.splice(index, 1);
      saveStoredData(CHORE_STORAGE_KEY, chores, "chores");
      renderChores(chores);
    });

    row.append(checkbox, text, assignee, removeButton);
    listElement.append(row);
  });
}

function initializeChores() {
  const chores = loadStoredData(
    CHORE_STORAGE_KEY,
    (data) => Array.isArray(data) && data.every(isValidChore),
    "chores",
    []
  );
  const form = document.getElementById("chore-form");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = form.querySelector(".list-input");
    const assignee = form.querySelector("select");
    const text = input.value.trim();
    if (!text) return;

    chores.push({ text, assignedTo: assignee.value, completed: false });
    input.value = "";
    saveStoredData(CHORE_STORAGE_KEY, chores, "chores");
    renderChores(chores);
    input.focus();
  });

  renderChores(chores);
}

const page = document.body.dataset.page;
if (page === "home") initializeHome();
if (page === "list") initializeListPage();
if (page === "chores") initializeChores();
