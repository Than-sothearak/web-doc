(() => {
  const tasks = window.WEBDOC_TASKS || [];
  const grid = document.getElementById("task-grid");
  const taskNav = document.getElementById("task-nav");

  function completedCount(task) {
    try {
      const saved = JSON.parse(localStorage.getItem(`webdoc:${task.id}:completed:v1`) || "[]");
      if (!Array.isArray(saved)) return 0;
      return saved.filter((id) => /^step-\d+$/.test(id) && Number(id.slice(5)) <= task.steps.length).length;
    } catch (error) {
      return 0;
    }
  }

  function makeTaskCard(task) {
    const done = completedCount(task);
    const total = task.steps.length;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const link = document.createElement("a");
    link.className = "task-card";
    link.href = `task.html?id=${encodeURIComponent(task.id)}`;
    link.setAttribute("aria-label", `Open ${task.title}, ${total} steps`);

    const top = document.createElement("div");
    top.className = "task-card-top";
    const icon = document.createElement("span");
    icon.className = "task-card-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = task.icon || "•";
    const category = document.createElement("span");
    category.className = "task-card-category";
    category.textContent = task.category;
    top.append(icon, category);

    const title = document.createElement("h3");
    title.textContent = task.title;
    const description = document.createElement("p");
    description.className = "task-card-description";
    description.textContent = task.description;

    const tags = document.createElement("div");
    tags.className = "task-card-tags";
    task.tags.forEach((text) => {
      const tag = document.createElement("span");
      tag.className = "task-card-tag";
      tag.textContent = text;
      tags.appendChild(tag);
    });

    const progress = document.createElement("div");
    progress.className = "task-card-progress";
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-label", "Task checklist progress");
    progress.setAttribute("aria-valuemin", "0");
    progress.setAttribute("aria-valuemax", String(total));
    progress.setAttribute("aria-valuenow", String(done));
    const progressBar = document.createElement("span");
    progressBar.style.width = `${percent}%`;
    progress.appendChild(progressBar);

    const bottom = document.createElement("div");
    bottom.className = "task-card-bottom";
    const stepCount = document.createElement("span");
    stepCount.className = "task-card-step-count";
    stepCount.textContent = `${done} of ${total} steps complete`;
    const open = document.createElement("span");
    open.className = "task-card-open";
    open.textContent = "Open guide →";
    bottom.append(stepCount, open);

    link.append(top, title, description, tags, progress, bottom);
    return link;
  }

  function makeTaskNavItem(task, index) {
    const link = document.createElement("a");
    link.href = `task.html?id=${encodeURIComponent(task.id)}`;
    const number = document.createElement("span");
    number.className = "nav-step-number";
    number.textContent = String(index + 1).padStart(2, "0");
    const title = document.createElement("span");
    title.textContent = task.title;
    link.append(number, title);
    return link;
  }

  tasks.forEach((task, index) => {
    grid.appendChild(makeTaskCard(task));
    taskNav.appendChild(makeTaskNavItem(task, index));
  });

  $("#task-count").text(`${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} in your library`);

  if (!tasks.length) {
    const empty = document.createElement("div");
    empty.className = "dashboard-note";
    empty.textContent = "No task guides have been added yet.";
    grid.appendChild(empty);
  }
})();
