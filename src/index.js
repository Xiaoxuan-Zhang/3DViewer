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

const loadContent = () => {
  // Load local resources
  let promiseList = [];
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
