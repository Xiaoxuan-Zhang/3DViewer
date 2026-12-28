import WebGLRenderer from "src/WebGL/renderer.js";
import UI from "src/GUI/UI.js";
import Store from "src/store.js";
import Scene from "src/WebGL/scene.js";
import Camera from "src/WebGL/camera.js";
import Material from "src/WebGL/material.js";
import Texture from "src/WebGL/texture.js";
import Cubemap from "src/WebGL/cubemap.js";
import SimpleLight from "src/WebGL/simpleLight.js";

import Square from "src/WebGL/geometries/square.js";
import CustomObject from "src/WebGL/geometries/object.js";
import parseObj from "src/WebGL/lib/objParser";

const CANVAS_ID = "webgl-canvas";

const _createGround = (
  data,
  {
    translate = [0.0, 0.0, 0.0],
    scale = [1.0, 1.0, 1.0],
    rotateDegree = 0.0,
    rotateAxis = [0, 1, 0],
    autoRotate = false,
  }
) => {
  const geo = new Square();
  const { shaders } = data;
  const uniforms = {
    u_model: { type: "mat4", value: geo.modelMatrix },
    u_normalMatrix: { type: "mat4", value: geo.normalMatrix },
    u_color: { type: "v3", value: [0.32, 0.34, 0.39] },
  };
  const colorShader = shaders["3D"]["SimpleColor"];
  const material = new Material({ uniforms, shaders: colorShader });
  geo.addMaterial(material);
  geo.translate(translate);
  geo.rotate(rotateDegree, rotateAxis);
  geo.scale(scale);
  geo.autoRotate = autoRotate;
  return geo;
};

const _createSkybox = (data) => {
  const geo = new Square();
  const { images, shaders } = data;
  const texImg = images["noise64"].img;
  const skyShader = shaders["3D"]["Sky"];
  const uniforms = {
    u_noisemap: { type: "texture", value: new Texture(texImg) },
    u_time: { type: "t", value: 0.0 },
  };
  const material = new Material({ uniforms, shaders: skyShader });
  geo.addMaterial(material);
  return geo;
};

const _createObject = (data) => {
  const { model, shaders, currentModel } = data;
  const customModel = model[currentModel];
  if (!customModel.model) customModel.model = parseObj(customModel.text);
  const geo = new CustomObject(customModel.model);
  const uniforms = {
    u_model: { type: "mat4", value: geo.modelMatrix },
    u_normalMatrix: { type: "mat4", value: geo.normalMatrix },
  };
  const simple = data.currentShader["3D"] === "SimpleColor";
  if (simple) {
    uniforms.u_color = { type: "v3", value: [0.68, 0.8, 0.95] };
  } else {
    Object.entries(customModel.textures).forEach(([key, map]) => {
      uniforms["u_" + key] = { type: "texture", value: new Texture(map.img) };
    });
  }
  geo.addMaterial(
    new Material({ uniforms, shaders: shaders["3D"][simple ? "SimpleColor" : "PBR"] })
  );
  return geo;
};

const create3DScene = (storeData) => {
  const { cameraInfo, lightInfo } = storeData;
  const scene = new Scene();
  const camera = new Camera({ ...cameraInfo });
  camera.setPerspective(40.0, 2, 0.1, 100);
  const object = _createObject(storeData);
  scene.addGeometry(object);
  let floor = Infinity;
  for (let i = 1; i < object.vertices.length; i += 3) floor = Math.min(floor, object.vertices[i]);
  const ground = _createGround(storeData, {
    translate: [0, floor - 0.01, 0],
    scale: [50.0, 50.0, 50.0],
    rotateDegree: -90,
    rotateAxis: [1, 0, 0],
  });
  scene.addGeometry(ground);

  // Add a skybox
  const skybox = _createSkybox(storeData);
  scene.skybox = skybox;

  const light = new SimpleLight({ ...lightInfo });
  scene.setLight(light);
  return { scene, camera };
};

const createFullScreenSquad = (storeData) => {
  const scene = new Scene();
  const camera = new Camera();

  //  Add square
  const geo = new Square();

  const { textures, images, cubemaps, cubemapTextures } = storeData;
  const uniforms = {
    u_time: { type: "t" },
    u_mouse: { type: "mouse" },
    u_resolution: { type: "resolution" },
  };
  const currentShader = storeData.currentShader["2D"];
  const shader = storeData.shaders["2D"][currentShader];
  scene.dragCamera = shader.dragCamera;
  // Set 2D texture
  if (currentShader in textures) {
    textures[currentShader].forEach((item, i) => {
      let idx = i === 0 ? "" : i;
      uniforms[`u_sample${idx}`] = { type: "texture", value: new Texture(images[item].img) };
    });
  }
  // Set cubemap texture
  if (currentShader in cubemapTextures) {
    cubemapTextures[currentShader].forEach((item, i) => {
      let idx = i === 0 ? "" : i;
      uniforms[`u_cubemap${idx}`] = { type: "cubemap", value: new Cubemap(cubemaps[item]) };
    });
  }
  const material = new Material({ uniforms, shaders: shader });
  geo.addMaterial(material);
  scene.addGeometry(geo);
  return { scene, camera };
};

export function render() {
  const renderer = new WebGLRenderer(CANVAS_ID);
  const data = Store.get();
  function refresh() {
    const is3D = data.currentScene === "3D";
    const { scene, camera } = is3D ? create3DScene(data) : createFullScreenSquad(data);
    renderer.setMultiPass(is3D && data.currentShader["3D"] === "FinalPass");
    renderer.init(scene, camera);
  }
  UI(data, renderer, refresh);

  function animate() {
    renderer.render();
    requestAnimationFrame(animate);
  }
  animate();
}
