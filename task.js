(() => {
  const tasks = window.WEBDOC_TASKS || [];
  const taskId = new URLSearchParams(window.location.search).get("id");
  const task = tasks.find((item) => item.id === taskId);
  const content = document.getElementById("task-content");

  if (!task) {
    content.innerHTML = "";
    const message = document.createElement("section");
    message.className = "task-not-found";
    const heading = document.createElement("h1");
    heading.textContent = "Task guide not found";
    const description = document.createElement("p");
    description.textContent = "Choose a guide from your dashboard to open its steps.";
    const back = document.createElement("a");
    back.className = "btn btn-success";
    back.href = "index.html";
    back.textContent = "Back to dashboard";
    message.append(heading, description, back);
    content.appendChild(message);
    return;
  }

  const STORAGE_KEY = `webdoc:${task.id}:completed:v1`;
  const validators = {
    folderName: (value) => value.length <= 54 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
    projectLabel: (value) => /^[A-Za-z0-9](?:[A-Za-z0-9 _-]{0,52}[A-Za-z0-9])?$/.test(value),
    githubRepository: (value) => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(value),
    privateIpv4: isPrivateIpv4,
    privateCidr: isPrivateCidr,
    dnsLabel: (value) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(value),
    domain: (value) => /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value),
    absolutePath: (value) => /^\/[a-zA-Z0-9._/-]+$/.test(value) && !value.split("/").includes(".."),
    database: (value) => /^[a-zA-Z0-9_-]{1,64}$/.test(value),
    dockerName: (value) => /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$/.test(value)
  };
  let settings = { ...(task.defaults || {}) };
  let completed = new Set();
  let settingsConfirmed = false;
  let toastTimer;

  function ipv4Octets(address) {
    const parts = address.split(".");
    if (parts.length !== 4 || parts.some((part) => !/^(0|[1-9][0-9]{0,2})$/.test(part) || Number(part) > 255)) return null;
    return parts.map(Number);
  }

  function isPrivateIpv4(value) {
    const parts = ipv4Octets(value);
    if (!parts) return false;
    return parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168);
  }

  function isPrivateCidr(value) {
    const match = /^(.*)\/(?:[0-9]|[12][0-9]|3[0-2])$/.exec(value);
    return Boolean(match && isPrivateIpv4(match[1]));
  }

  function setGuideVisibility(visible) {
    ["step-nav-label", "step-nav", "guide-heading", "guide"].forEach((id) => {
      const element = document.getElementById(id);
      if (element) element.hidden = !visible;
    });
  }

  function currentValues() {
    const values = {};
    (task.variables || []).forEach((variable) => {
      values[variable.token] = settings[variable.key] ?? "";
    });
    if (typeof task.deriveTokens === "function") Object.assign(values, task.deriveTokens(settings));
    return values;
  }

  function expandTemplate(source) {
    const values = currentValues();
    return source.replace(/\[\[([A-Z_]+)\]\]/g, (match, token) =>
      Object.prototype.hasOwnProperty.call(values, token) ? values[token] : match
    );
  }

  function appendTemplatedText(element, source) {
    const values = currentValues();
    const pattern = /\[\[([A-Z_]+)\]\]/g;
    let start = 0;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      if (match.index > start) element.appendChild(document.createTextNode(source.slice(start, match.index)));
      if (Object.prototype.hasOwnProperty.call(values, match[1])) {
        const span = document.createElement("span");
        span.className = "code-var";
        span.dataset.valueKey = match[1];
        span.textContent = values[match[1]];
        element.appendChild(span);
      } else {
        element.appendChild(document.createTextNode(match[0]));
      }
      start = pattern.lastIndex;
    }
    if (start < source.length) element.appendChild(document.createTextNode(source.slice(start)));
  }

  function addTextElement(parent, tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    appendTemplatedText(element, value);
    parent.appendChild(element);
    return element;
  }

  function renderBlock(parent, block) {
    if (block.type === "paragraph") {
      addTextElement(parent, "p", "step-paragraph", block.value);
      return;
    }
    if (block.type === "note") {
      const box = document.createElement("div");
      box.className = `callout${block.tone === "success" ? " success" : block.tone === "danger" ? " danger" : ""}`;
      appendTemplatedText(box, block.value);
      parent.appendChild(box);
      return;
    }
    if (block.type === "list" || block.type === "ordered") {
      const listElement = document.createElement(block.type === "ordered" ? "ol" : "ul");
      listElement.className = "step-list";
      block.items.forEach((item) => addTextElement(listElement, "li", "", item));
      parent.appendChild(listElement);
      return;
    }
    if (block.type === "diagram") {
      const wrapper = document.createElement("div");
      wrapper.className = "diagram-card";
      const pre = document.createElement("pre");
      const text = document.createElement("code");
      appendTemplatedText(text, block.value);
      pre.appendChild(text);
      wrapper.appendChild(pre);
      parent.appendChild(wrapper);
      return;
    }
    if (block.type === "code") {
      const wrapper = document.createElement("div");
      wrapper.className = "code-card";
      const toolbar = document.createElement("div");
      toolbar.className = "code-toolbar";
      const label = document.createElement("div");
      label.className = "code-toolbar-label";
      label.textContent = block.label;
      const language = document.createElement("span");
      language.className = "code-language";
      language.textContent = block.language;
      label.appendChild(language);
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "copy-button";
      copy.setAttribute("aria-label", `Copy ${block.label}`);
      copy.innerHTML = "<span aria-hidden=\"true\">▢</span><span>Copy</span>";
      const pre = document.createElement("pre");
      const text = document.createElement("code");
      appendTemplatedText(text, block.value);
      copy.addEventListener("click", () => copyToClipboard(text.textContent, copy));
      toolbar.append(label, copy);
      pre.appendChild(text);
      wrapper.append(toolbar, pre);
      parent.appendChild(wrapper);
      return;
    }
    if (block.type === "table") {
      const wrapper = document.createElement("div");
      wrapper.className = "step-table-wrap";
      const tableElement = document.createElement("table");
      tableElement.className = "step-table";
      const thead = document.createElement("thead");
      const headingRow = document.createElement("tr");
      block.headers.forEach((heading) => addTextElement(headingRow, "th", "", heading));
      thead.appendChild(headingRow);
      const tbody = document.createElement("tbody");
      block.rows.forEach((row) => {
        const tr = document.createElement("tr");
        row.forEach((cell, index) => {
          const td = document.createElement("td");
          if (index === block.commandColumn) {
            const inline = document.createElement("code");
            inline.className = "table-code";
            appendTemplatedText(inline, cell);
            td.appendChild(inline);
            const copy = document.createElement("button");
            copy.type = "button";
            copy.className = "copy-inline";
            copy.textContent = "Copy";
            copy.setAttribute("aria-label", "Copy command");
            copy.addEventListener("click", () => copyToClipboard(inline.textContent, copy));
            td.appendChild(copy);
          } else {
            appendTemplatedText(td, cell);
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      tableElement.append(thead, tbody);
      wrapper.appendChild(tableElement);
      parent.appendChild(wrapper);
      return;
    }
    if (block.type === "references") {
      const group = document.createElement("div");
      group.className = "reference-group";
      const title = document.createElement("h4");
      title.className = "reference-title";
      title.textContent = block.title || "References";
      const references = document.createElement("ul");
      references.className = "reference-list";
      block.items.forEach(([label, href]) => {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = `${label} ↗`;
        li.appendChild(link);
        references.appendChild(li);
      });
      group.append(title, references);
      parent.appendChild(group);
    }
  }

  function buildSettingsForm() {
    const form = document.getElementById("settings-form");
    form.replaceChildren();
    form.classList.toggle("single-setting", (task.variables || []).length === 1);
    (task.variables || []).forEach((variable) => {
      const field = document.createElement("div");
      field.className = "settings-field";
      const inputId = `setting-${variable.key}`;
      const label = document.createElement("label");
      label.className = "settings-field-label";
      label.htmlFor = inputId;
      const labelText = document.createElement("span");
      labelText.textContent = variable.label;
      const priority = document.createElement("span");
      priority.className = `priority-badge ${variable.priority === "recommended" ? "priority-recommended" : "priority-optional"}`;
      priority.textContent = variable.priority === "recommended" ? "Recommended" : "Optional";
      label.append(labelText, priority);
      const input = document.createElement("input");
      input.className = "form-control";
      input.id = inputId;
      input.type = "text";
      input.autocomplete = "off";
      input.spellcheck = false;
      if (variable.maxLength) input.maxLength = variable.maxLength;
      input.value = settings[variable.key] ?? "";
      input.dataset.setting = variable.key;
      const hint = document.createElement("div");
      hint.className = "settings-field-hint";
      hint.textContent = variable.hint || "";
      const feedback = document.createElement("div");
      feedback.className = "invalid-feedback";
      feedback.textContent = variable.help || "Enter a valid value.";
      field.append(label, input, hint, feedback);
      form.appendChild(field);
    });
  }

  function renderValueTable(containerId, rows, fieldHeading, valueHeading) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.replaceChildren();
    const tableElement = document.createElement("table");
    tableElement.className = "settings-output-table";
    const thead = document.createElement("thead");
    const headingRow = document.createElement("tr");
    [fieldHeading, valueHeading].forEach((headingText) => {
      const heading = document.createElement("th");
      heading.scope = "col";
      heading.textContent = headingText;
      headingRow.appendChild(heading);
    });
    thead.appendChild(headingRow);
    const tbody = document.createElement("tbody");
    rows.forEach((row) => {
      const tr = document.createElement("tr");
      const label = document.createElement("th");
      label.scope = "row";
      label.textContent = row.label;
      const value = document.createElement("td");
      const valueText = document.createElement("code");
      valueText.className = row.token ? "settings-value-code" : "settings-value-note";
      if (row.token) appendTemplatedText(valueText, `[[${row.token}]]`);
      else valueText.textContent = row.value || "";
      value.appendChild(valueText);
      tr.append(label, value);
      tbody.appendChild(tr);
    });
    tableElement.append(thead, tbody);
    container.appendChild(tableElement);
  }

  function renderSettingsOutputs() {
    renderValueTable("generated-fields", task.generatedFields || [], "Dynamic field", "Generated value");
    renderValueTable("fixed-fields", (task.fixedFields || []).map(([label, value]) => ({ label, value })), "Field", "Default value");
  }

  function loadProgress() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (Array.isArray(stored)) {
        completed = new Set(stored.filter((id) => task.steps.some((step, index) => `step-${index + 1}` === id)));
      }
    } catch (error) {
      completed = new Set();
    }
  }

  function saveProgress() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...completed])); }
    catch (error) { /* The checklist still works for this page view when storage is unavailable. */ }
  }

  function updateProgress() {
    const total = task.steps.length;
    const count = completed.size;
    const percent = total ? Math.round((count / total) * 100) : 0;
    $("#progress-count").text(`${count} / ${total}`);
    $("#progress-caption").text(count === total ? "All steps complete" : count ? `${percent}% complete` : "Your checklist is ready");
    $("#progress-bar").css("width", `${percent}%`).closest(".progress").attr("aria-valuenow", String(percent));
    task.steps.forEach((step, index) => {
      const id = `step-${index + 1}`;
      const isDone = completed.has(id);
      $(`#${id}`).toggleClass("completed", isDone).find(".step-complete").prop("checked", isDone);
      $(`#nav-${id}`).toggleClass("completed", isDone).find(".nav-step-number").text(isDone ? "✓" : String(index + 1));
    });
  }

  function renderTask() {
    const detailTitle = expandTemplate(task.detailTitle || task.title);
    $("#task-title, #task-breadcrumb, #sidebar-task-title").text(detailTitle);
    $("#task-category").text(task.category || "Task guide");
    $("#task-description").text(expandTemplate(task.description || "Follow this guide one step at a time."));
    $("#task-source-note").text(expandTemplate(task.sourceNotice || "Check the instructions against your environment before running commands."));
    $("#task-step-count").text(`${task.steps.length} steps · your checklist progress is saved in this browser`);
    document.title = `Webdoc — ${detailTitle}`;
    const tags = document.getElementById("task-tags");
    tags.replaceChildren();
    (task.tags || []).forEach((tagText) => {
      const tag = document.createElement("span");
      tag.className = "meta-pill";
      tag.textContent = tagText;
      tags.appendChild(tag);
    });
    $(".settings-hint").text(expandTemplate(task.settingsHint || "Set task values below. Changes update the guide for this page view only."));
    $("#guide-heading h2").text(task.guideHeading || "Task guide");

    const nav = document.getElementById("step-nav");
    const guide = document.getElementById("guide");
    nav.replaceChildren();
    guide.replaceChildren();
    task.steps.forEach((step, index) => {
      const id = `step-${index + 1}`;
      const navLink = document.createElement("a");
      navLink.id = `nav-${id}`;
      navLink.href = `#${id}`;
      const navNumber = document.createElement("span");
      navNumber.className = "nav-step-number";
      navNumber.textContent = String(index + 1);
      const navTitle = document.createElement("span");
      const stepTitle = expandTemplate(step.title);
      navTitle.textContent = stepTitle;
      navLink.append(navNumber, navTitle);
      nav.appendChild(navLink);

      const article = document.createElement("article");
      article.id = id;
      article.className = "step-card";
      article.setAttribute("aria-labelledby", `${id}-title`);
      const header = document.createElement("div");
      header.className = "step-header";
      const number = document.createElement("div");
      number.className = "step-index";
      number.textContent = String(index + 1).padStart(2, "0");
      const titleWrap = document.createElement("div");
      titleWrap.className = "step-title-wrap";
      const title = document.createElement("h3");
      title.id = `${id}-title`;
      title.textContent = stepTitle;
      const subtitle = document.createElement("p");
      subtitle.className = "step-subtitle";
      subtitle.textContent = expandTemplate(step.subtitle || "");
      titleWrap.append(title, subtitle);
      const checkLabel = document.createElement("label");
      checkLabel.className = "step-check";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "form-check-input step-complete";
      check.setAttribute("aria-label", `Mark step ${index + 1} complete: ${stepTitle}`);
      check.addEventListener("change", () => {
        if (check.checked) completed.add(id);
        else completed.delete(id);
        saveProgress();
        updateProgress();
      });
      const checkText = document.createElement("span");
      checkText.textContent = "Done";
      checkLabel.append(check, checkText);
      header.append(number, titleWrap, checkLabel);
      const stepContent = document.createElement("div");
      stepContent.className = "step-content";
      (step.blocks || []).forEach((block) => renderBlock(stepContent, block));
      article.append(header, stepContent);
      guide.appendChild(article);
    });
    updateProgress();
  }

  function updateVariableValues() {
    const values = currentValues();
    document.querySelectorAll("[data-value-key]").forEach((span) => {
      span.textContent = values[span.dataset.valueKey] ?? "";
    });
    const detailTitle = expandTemplate(task.detailTitle || task.title);
    $("#task-title, #task-breadcrumb, #sidebar-task-title").text(detailTitle);
    $("#task-description").text(expandTemplate(task.description || "Follow this guide one step at a time."));
    $("#task-source-note").text(expandTemplate(task.sourceNotice || "Check the instructions against your environment before running commands."));
    $(".settings-hint").text(expandTemplate(task.settingsHint || "Set task values below. Changes update the guide for this page view only."));
    document.title = `Webdoc — ${detailTitle}`;
    task.steps.forEach((step, index) => {
      const stepId = `step-${index + 1}`;
      const stepTitle = expandTemplate(step.title);
      const navLink = document.getElementById(`nav-${stepId}`);
      if (navLink && navLink.lastElementChild) navLink.lastElementChild.textContent = stepTitle;
      const article = document.getElementById(stepId);
      if (article) {
        article.querySelector("h3").textContent = stepTitle;
        article.querySelector(".step-subtitle").textContent = expandTemplate(step.subtitle || "");
      }
      const check = document.querySelector(`#${stepId} .step-complete`);
      if (check) check.setAttribute("aria-label", `Mark step ${index + 1} complete: ${expandTemplate(step.title)}`);
    });
  }

  function validateSetting(variable, value) {
    const validator = validators[variable.validation];
    return validator ? validator(value) : value.length > 0 && !/[\r\n<>]/.test(value);
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 1700);
  }

  async function copyToClipboard(value, button) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = value;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) throw new Error("Clipboard copy was not available");
      }
      button.classList.add("copied");
      button.textContent = "Copied";
      showToast("Copied to clipboard");
      window.setTimeout(() => {
        button.classList.remove("copied");
        if (button.classList.contains("copy-inline")) button.textContent = "Copy";
        else button.innerHTML = "<span aria-hidden=\"true\">▢</span><span>Copy</span>";
      }, 1300);
    } catch (error) {
      showToast("Copy was blocked — select and copy the text instead.");
    }
  }

  function activateScrollTracking() {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          $("#step-nav a").removeClass("active");
          $(`#nav-${entry.target.id}`).addClass("active");
        }
      });
    }, { rootMargin: "-12% 0px -78% 0px" });
    document.querySelectorAll(".step-card").forEach((step) => observer.observe(step));
  }

  $("#settings-form").on("input", "[data-setting]", function () {
    const variable = task.variables.find((item) => item.key === this.dataset.setting);
    if (!variable) return;
    if (settingsConfirmed) {
      settingsConfirmed = false;
      setGuideVisibility(false);
      document.getElementById("settings-card").open = true;
    }
    const value = this.value.trim();
    const isValid = validateSetting(variable, value);
    this.classList.toggle("is-invalid", !isValid);
    this.setAttribute("aria-invalid", String(!isValid));
    if (isValid) {
      settings[variable.key] = value;
      updateVariableValues();
    }
    const invalidCount = document.querySelectorAll("[data-setting].is-invalid").length;
    const status = $("#settings-status");
    status.toggleClass("error", invalidCount > 0);
    if (!isValid) status.text("Fix the highlighted value; commands keep the last valid setting.");
    else if (invalidCount) status.text("One or more fields need a valid value before they can update commands.");
    else status.text("Values updated. Confirm to show the guide.");
  });

  $("#confirm-values").on("click", () => {
    let firstInvalid = null;
    (task.variables || []).forEach((variable) => {
      const input = document.querySelector(`[data-setting="${variable.key}"]`);
      const valid = input && validateSetting(variable, input.value.trim());
      if (input) {
        input.classList.toggle("is-invalid", !valid);
        input.setAttribute("aria-invalid", String(!valid));
      }
      if (!valid && !firstInvalid) firstInvalid = input;
    });
    if (firstInvalid) {
      $("#settings-status").addClass("error").text("Fix the highlighted values before opening the guide.");
      firstInvalid.focus();
      return;
    }
    settingsConfirmed = true;
    setGuideVisibility(true);
    $("#settings-status").removeClass("error").text("Values confirmed. The guide is ready below.");
    const heading = document.getElementById("guide-heading");
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("#reset-values").on("click", () => {
    settingsConfirmed = false;
    setGuideVisibility(false);
    document.getElementById("settings-card").open = true;
    settings = { ...(task.defaults || {}) };
    (task.variables || []).forEach((variable) => {
      const input = document.querySelector(`[data-setting="${variable.key}"]`);
      input.value = settings[variable.key] ?? "";
      input.classList.remove("is-invalid");
      input.setAttribute("aria-invalid", "false");
    });
    updateVariableValues();
    $("#settings-status").removeClass("error").text("Example values restored. Confirm to show the guide.");
  });

  $("#reset-progress").on("click", () => {
    completed.clear();
    saveProgress();
    updateProgress();
    showToast("Checklist progress reset");
  });

  buildSettingsForm();
  renderSettingsOutputs();
  loadProgress();
  renderTask();
  setGuideVisibility(false);
  activateScrollTracking();
})();
