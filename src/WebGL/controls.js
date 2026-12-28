export default function controls(renderer) {
  const canvas = renderer.domElement;
  const pointers = new Map();
  let yaw, pitch, zoom;
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  function apply() {
    if (!renderer.scene?.skybox) return;
    const camera = renderer.camera;
    pitch = clamp(pitch, -85, 85);
    zoom = clamp(zoom, 0.34, 4);
    camera.yaw = yaw;
    camera.pitch = pitch;
    camera.update();
    const distance = (6.9 * zoom) / Math.min(1, camera.aspectRatio);
    camera.setPosition(camera.front.map((x) => -x * distance));
    camera.updateViewProjectionInvMatrix();
  }
  function reset() {
    yaw = -110;
    pitch = -10;
    zoom = 1;
    apply();
  }
  reset();
  const span = () => {
    const [a, b] = pointers.values();
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    canvas.onpointermove(e);
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => pointers.delete(e.pointerId);
  canvas.onpointermove = (e) => {
    const r = canvas.getBoundingClientRect();
    // Keep pointer input relative across resizes, independent of the 3D orbit.
    if (!renderer.scene?.skybox) {
      const camera = renderer.scene?.dragCamera;
      if (camera && !pointers.has(e.pointerId)) return;
      const uv = camera || renderer.pointerUV;
      uv[0] = clamp((e.clientX - r.left) / r.width, 0, 1);
      uv[1] = clamp((r.bottom - e.clientY) / r.height, 0, 1);
      return;
    }
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    if (pointers.size === 2) {
      const before = span();
      pointers.set(e.pointerId, e);
      zoom *= before / span();
    } else {
      yaw -= ((e.clientX - prev.clientX) * 180) / r.width;
      pitch -= ((e.clientY - prev.clientY) * 150) / r.height;
      pointers.set(e.pointerId, e);
    }
    apply();
  };
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!renderer.scene?.skybox) return;
      e.preventDefault();
      zoom *= Math.exp(e.deltaY * 0.001);
      apply();
    },
    { passive: false }
  );
  canvas.onkeydown = (e) => {
    const key = e.key.toLowerCase();
    if (!renderer.scene?.skybox || e.metaKey || e.ctrlKey) return;
    if (["arrowleft", "j", "a"].includes(key)) yaw -= 6;
    else if (["arrowright", "l", "d"].includes(key)) yaw += 6;
    else if (["arrowup", "i"].includes(key)) pitch += 6;
    else if (["arrowdown", "k"].includes(key)) pitch -= 6;
    else if (["+", "=", "w"].includes(key)) zoom *= 0.9;
    else if (["-", "s"].includes(key)) zoom /= 0.9;
    else if (key === "home") reset();
    else return;
    e.preventDefault();
    apply();
  };
  return { apply, reset };
}
