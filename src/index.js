import "./style/style.scss";
import Store from "src/store.js";
import { render } from "src/app.js";

const addModelLoaderPromise = (model) => {
  return fetch(model.path)
    .then((response) => {
      if (!response.ok) throw new Error("Could not load " + model.path);
      return response.text();
    })
    .then((text) => {
      model.text = text;
      return text;
    });
};

// Create promises for loading images
const addImageLoaderPromises = (images) => {
  return Object.keys(images).map((key) => {
    const imgPath = images[key].path;
    if (!imgPath) return null;
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.addEventListener("load", () => resolve({ img, key }));
      img.addEventListener("error", (err) => reject(err));
      img.src = images[key].path;
    }).then(({ img, key }) => {
      images[key].img = img;
      return { img, key };
    });
  });
};

// Reset in 7ffc84c saved the full preset as a draft. Only retire that exact
// stock copy. Even a one-character edit remains the user's own shader.
async function migrateReset(key, oldPreset) {
  try {
    const saved = sessionStorage.getItem(key);
    if (!saved || !crypto.subtle) return;
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(saved));
    const hex = Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
    if (hex === oldPreset && sessionStorage.getItem(key) === saved) sessionStorage.removeItem(key);
  } catch {
    // Leave storage alone when browser privacy settings restrict access.
  }
}

const loadContent = () => {
  // Load local resources
  let promiseList = [
    migrateReset("3DViewer:2D:Glow", "cf5fa0ca51247442e824b8458a3d83c19d6afe6d8e532c3215e1a9fa3e895c5e"),
    migrateReset("3DViewer:3D:PBR", "78d67ef195737b7e073ca314c5bfd1a14bec88864a21f7ee745636ce7961afc2"),
  ];
  const models = Store.getById("model");

  // Load example 3D model textures
  Object.keys(models).forEach((key) => {
    const model = models[key];
    const textures = model.textures;
    promiseList = promiseList.concat(addImageLoaderPromises(textures));
    promiseList.push(addModelLoaderPromise(model));
  });

  // Load images
  const images = Store.getById("images");
  promiseList = promiseList.concat(addImageLoaderPromises(images));

  // Load cubemaps
  const cubemaps = Store.getById("cubemaps");
  Object.keys(cubemaps).forEach((key) => {
    const cubemapTextures = cubemaps[key];
    promiseList = promiseList.concat(addImageLoaderPromises(cubemapTextures));
  });

  // Wait for all promises to resolve before rendering
  Promise.all(promiseList)
    .then(() => {
      render();
      document.getElementById("loading-screen").hidden = true;
    })
    .catch((error) => {
      document.getElementById("loading-screen").textContent =
        error.message || "Scene failed to load. Reload to retry.";
    });
};
loadContent();
