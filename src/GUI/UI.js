import parseObj from "../WebGL/lib/objParser";

const byId = (id) => document.getElementById(id);

function setupEditor() {
  const source = byId("source"),
    lines = byId("lines"),
    highlight = byId("highlight");
  source.onscroll = () => {
    lines.scrollTop = highlight.scrollTop = source.scrollTop;
    highlight.scrollLeft = source.scrollLeft;
  };
  function paint() {
    const code = source.value;
    lines.textContent =
      code
        .split("\n")
        .map((_, i) => i + 1)
        .join("\n") + "\n ";
    const escaped = code.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    highlight.innerHTML =
      escaped.replace(
        /\/\/.*|\/\*[\s\S]*?\*\/|#.*|\b(?:uniform|precision|highp|mediump|const|in|out|void|if|else|for|return|float|int|vec[234]|mat[234]|sampler2D|[0-9]+\.?[0-9]*)\b/g,
        (token) => {
          const tag = token.startsWith("/")
            ? "em"
            : /^(vec|mat|float|int|sampler|[0-9])/.test(token)
              ? "i"
              : "b";
          return "<" + tag + ">" + token + "</" + tag + ">";
        }
      ) + "\n ";
    source.onscroll();
  }
  return paint;
}

const mapLabels = {
  color: "Color",
  normal: "Normal",
  metallic: "Metallic",
  roughness: "Roughness",
  ao: "AO",
  emission: "Emission",
};

function setupAssets(data, refresh, renderer) {
  const limit = renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE);
  const model = byId("model"),
    notice = byId("notice");
  const current = () => data.model[data.currentModel];
  function solid(color) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    return canvas;
  }
  const white = solid("white");
  const black = solid("black");
  const gray = solid("#808080");
  Object.values(data.model).forEach((item) => {
    if (!item.textures.metallic.img) item.textures.metallic = { img: black, name: "Non-metallic" };
    if (!item.textures.roughness.img) item.textures.roughness = { img: gray, name: "50% roughness" };
    if (!item.textures.ao?.img) item.textures.ao = { img: white };
    // Always bind an explicit black texel so emission cannot alias texture unit zero.
    item.textures.emission = { img: black };
  });

  function applyMap(key, target, img, name) {
    if (target.url) URL.revokeObjectURL(target.url);
    Object.assign(target, { img, url: img.src, name, pending: null });
    if (target !== current().textures[key]) return;
    notice.textContent = "";
    redraw();
    if (data.currentScene === "3D") renderer.updateTexture("u_" + key, img);
  }

  byId("clear-emission").onclick = () => {
    applyMap("emission", current().textures.emission, black);
    byId("maps").querySelector('[data-map="emission"] input').focus();
  };

  function redraw() {
    const emission = current().textures.emission;
    byId("emission-info").hidden = !emission.name;
    byId("emission-name").textContent = emission.name || "";
    byId("maps").replaceChildren();
    for (const [key, name] of Object.entries(mapLabels)) {
      const target = current().textures[key];
      const label = document.createElement("label");
      label.className = "file";
      label.dataset.map = key;
      label.title = target.name || target.path?.split("/").pop() ||
        (key === "emission" ? "Add emission map" : "White");
      const thumb = new Image();
      thumb.alt = "";
      thumb.src = target.img.src || target.img.toDataURL();
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.setAttribute("aria-label", "Replace " + name + " map");
      label.append(thumb, name, input);
      byId("maps").append(label);
      input.onchange = async () => {
        const [file] = input.files;
        if (!file) return;
        input.value = "";
        const img = new Image();
        target.pending = img;
        img.src = URL.createObjectURL(file);
        try {
          await img.decode();
          if (target.pending !== img) return;
          if (Math.max(img.naturalWidth, img.naturalHeight) > limit) {
            notice.textContent = "Choose an image up to " + limit + " pixels per side.";
            return;
          }
          applyMap(key, target, img, file.name);
        } catch {
          if (target.pending === img && target === current().textures[key]) {
            notice.textContent = "Choose a valid image for " + name + ".";
          }
        } finally {
          if (target.pending === img) target.pending = null;
          if (target.img !== img) URL.revokeObjectURL(img.src);
        }
      };
    }
  }
  let request = 0;
  model.onchange = () => {
    request++;
    data.currentModel = model.value;
    notice.textContent = "";
    redraw();
    refresh();
  };
  byId("obj").onchange = async (e) => {
    const [file] = e.target.files;
    if (!file) return;
    e.target.value = "";
    const id = ++request;
    try {
      const text = await file.text();
      if (request !== id) return;
      const mesh = parseObj(text);
      data.model.local = { model: mesh, textures: current().textures };
      model.querySelector("[value=local]")?.remove();
      model.add(new Option(file.name, "local"));
      data.currentModel = model.value = "local";
      notice.textContent = "";
      if (data.currentScene === "3D") {
        renderer.controls.reset();
        refresh();
      }
    } catch (error) {
      notice.textContent = error.message;
    }
  };
  redraw();
}

export default function UI(data, renderer, refresh) {
  const shader = byId("shader"),
    source = byId("source"),
    status = byId("status");
  const modes = [...document.querySelectorAll("[data-mode]")];
  const editor = byId("editor");
  const desktop = matchMedia("(min-width:900px)").matches;
  editor.open = desktop;
  editor.addEventListener("toggle", () => {
    if (editor.open && !matchMedia("(min-width:900px)").matches)
      editor.scrollIntoView({ block: "nearest" });
  });
  byId("material").open = desktop;
  const paint = setupEditor();
  const drafts = new Map(),
    original = new Map();
  const selected = () => data.shaders[data.currentScene][data.currentShader[data.currentScene]];
  const storageKey = () =>
    "3DViewer:" + data.currentScene + ":" + data.currentShader[data.currentScene];
  let timer;
  function compile() {
    clearTimeout(timer);
    const target = selected();
    byId("errors").textContent = "";
    try {
      if (source.value !== target.fragment) renderer.updateShader(target, source.value);
      status.textContent = "Compiled";
    } catch (error) {
      status.textContent = "Compile error";
      byId("errors").textContent = error.message;
    }
  }
  function show() {
    clearTimeout(timer);
    const mode = data.currentScene;
    const is3D = mode === "3D";
    document.body.classList.toggle("flat", !is3D);
    modes.forEach((btn) => btn.setAttribute("aria-pressed", btn.dataset.mode === mode));
    shader.replaceChildren(
      ...Object.keys(data.shaders[mode]).map((name) => new Option(name, name))
    );
    shader.value = data.currentShader[mode];
    const dragCamera = selected().dragCamera;
    byId("assets").hidden = !is3D;
    byId("home").hidden = !is3D && !dragCamera;
    byId("material").hidden = !is3D || shader.value !== "PBR";
    byId("hint").textContent = is3D
      ? "Drag to orbit · " + (navigator.maxTouchPoints ? "Pinch" : "Scroll") + " to zoom"
      : dragCamera ? "Drag to orbit" : "Move to interact";
    byId("notice").textContent = "";
    const target = selected();
    if (!original.has(target)) original.set(target, target.fragment);
    if (!drafts.has(target)) {
      try {
        const draft = sessionStorage.getItem(storageKey());
        if (draft !== null) drafts.set(target, draft);
      } catch {
        /* Private browsing may disable storage. */
      }
    }
    source.value = drafts.get(target) ?? target.fragment;
    source.scrollTop = source.scrollLeft = 0;
    paint();
    refresh();
    compile();
  }
  source.oninput = () => {
    drafts.set(selected(), source.value);
    try {
      if (source.value === original.get(selected())) sessionStorage.removeItem(storageKey());
      else sessionStorage.setItem(storageKey(), source.value);
    } catch {
      /* Keep the in-memory draft. */
    }
    paint();
    clearTimeout(timer);
    status.textContent = "Editing…";
    timer = setTimeout(compile, 400);
  };
  source.onkeydown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      compile();
    }
  };
  byId("run").onclick = compile;
  byId("reset").onclick = () => {
    source.value = original.get(selected());
    source.oninput();
    compile();
  };
  shader.onchange = () => {
    data.currentShader[data.currentScene] = shader.value;
    show();
  };
  modes.forEach(
    (btn) =>
      (btn.onclick = () => {
        data.currentScene = btn.dataset.mode;
        show();
      })
  );
  byId("home").onclick = () => {
    if (selected().dragCamera) selected().dragCamera.fill(0);
    else renderer.controls.reset();
  };
  const expand = byId("expand");
  expand.onclick = () => {
    const active = byId("preview").classList.toggle("expanded");
    expand.setAttribute("aria-pressed", active);
    expand.title = active ? "Exit expanded preview" : "Expand preview";
    expand.setAttribute("aria-label", expand.title);
    document.querySelector("aside").inert = document.querySelector("header").inert = active;
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && expand.getAttribute("aria-pressed") === "true") expand.click();
  });
  new ResizeObserver(() => {
    renderer.resizeCanvas();
    const canvas = renderer.domElement;
    byId("resolution").textContent = canvas.width + " × " + canvas.height;
  }).observe(renderer.domElement);
  setupAssets(data, refresh, renderer);
  show();
}
